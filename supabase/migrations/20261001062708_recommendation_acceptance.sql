-- Commit the enum extension before functions use the new value.
begin;
alter type public.book_status add value if not exists 'suggested';
commit;
begin;
create function social_private.book_text(input text) returns text
language plpgsql immutable strict set search_path='' as $$
declare value text:=input; entity text; code bigint;
begin
 value:=regexp_replace(value,'<[^>]+>',' ','g');
 value:=regexp_replace(value,'&amp;','&','gi');
 value:=regexp_replace(value,'&#0*39;|&apos;|&rsquo;',chr(39),'gi');
 value:=regexp_replace(value,'&quot;','"','gi');value:=regexp_replace(value,'&nbsp;',' ','gi');
 for entity in select distinct matched[1] from regexp_matches(value,'&#([0-9]+);','g') matched loop
  if char_length(entity)<8 then code:=entity::bigint;if code between 1 and 1114111 and code not between 55296 and 57343 then value:=replace(value,'&#'||entity||';',chr(code::integer));end if;end if;
 end loop;
 value:=replace(replace(value,'ß','ss'),'ẞ','ss');
 value:=translate(value,'ıİđĐłŁ','iiddll');
 -- Match the current client Turkish case-folding order, including Latin I.
 value:=replace(value,'I','ı');value:=regexp_replace(value,'[''’`´]','','g');
 value:=normalize(lower(value),NFKD);
 value:=regexp_replace(value,U&'[\0300-\036f]','','g');
 return btrim(regexp_replace(regexp_replace(value,'[^a-z0-9]+',' ','g'),'\s+',' ','g'));
end $$;
create function social_private.book_key(isbn text,title text,author text,publisher text,language text,publication_year text,media_type text,series text,issue_number text)
returns text language plpgsql immutable set search_path='' as $$
declare code text:=regexp_replace(upper(coalesce(isbn,'')),'[^0-9X]','','g'); total integer:=0; i integer; digit integer; payload text;
begin
 if code ~ '^[0-9]{9}[0-9X]$' then
  for i in 1..10 loop digit:=case when substr(code,i,1)='X' then 10 else substr(code,i,1)::integer end;total:=total+digit*(11-i);end loop;
  if total%11=0 then code:='978'||substr(code,1,9);total:=0;for i in 1..12 loop total:=total+substr(code,i,1)::integer*case when i%2=0 then 3 else 1 end;end loop;code:=code||((10-total%10)%10)::text;else code:='';end if;
 elsif code ~ '^(978|979)[0-9]{10}$' then
  for i in 1..12 loop total:=total+substr(code,i,1)::integer*case when i%2=0 then 3 else 1 end;end loop;
  if (10-total%10)%10<>substr(code,13,1)::integer then code:='';end if;
 else code:='';end if;
 if code<>'' then return 'isbn13:'||code;end if;
 if nullif(btrim(title),'') is null then return null;end if;
 payload:=jsonb_build_array(social_private.book_text(left(btrim(coalesce(title,'')),300)),social_private.book_text(left(btrim(coalesce(author,'')),300)),social_private.book_text(left(coalesce(publisher,''),200)),social_private.book_text(coalesce(language,'')),social_private.book_text(coalesce(publication_year,'')),social_private.book_text(coalesce(nullif(media_type,''),'book')),social_private.book_text(left(coalesce(series,''),500)),social_private.book_text(coalesce(issue_number,'')))::text;
 return 'metadata:'||encode(sha256(convert_to(payload,'UTF8')),'hex');
end $$;
revoke all on function social_private.book_text(text) from public,anon,authenticated;
revoke all on function social_private.book_key(text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function social_private.book_text(text),social_private.book_key(text,text,text,text,text,text,text,text,text) to authenticated;
alter table public.books add column recommendation_source text check(recommendation_source is null or recommendation_source='friend');
alter table public.books add column social_canonical_key text generated always as(social_private.book_key(isbn,title,author,publisher,language,publication_year,media_type,series,issue_number)) stored;
-- Non-unique: existing copies/duplicates remain valid and are never deleted.
create index books_user_social_key on public.books(user_id,social_canonical_key);
create function social_private.lock_book_owner()returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and new.user_id<>old.user_id then
  perform pg_advisory_xact_lock(hashtextextended(least(new.user_id,old.user_id)::text,0));perform pg_advisory_xact_lock(hashtextextended(greatest(new.user_id,old.user_id)::text,0));
 elsif tg_op='DELETE' then perform pg_advisory_xact_lock(hashtextextended(old.user_id::text,0));
 else perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));end if;
 if tg_op='DELETE' then return old;else return new;end if;
end $$;
revoke all on function social_private.lock_book_owner() from public,anon,authenticated;
create trigger books_social_owner_lock before insert or update or delete on public.books for each row execute function social_private.lock_book_owner();
create table social_private.accepted_items(
 share_id uuid not null references public.book_shares(id) on delete cascade,
 position smallint not null,
 recipient_user_id uuid not null references auth.users(id) on delete cascade,
 -- Audit identity only: no FK row lock on an existing book during acceptance.
 book_id uuid,
 primary key(share_id,position)
);
revoke all on social_private.accepted_items from public,anon,authenticated;
create function social_private.accept_share(share_id uuid,positions integer[] default null)returns jsonb
 language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); recommendation public.book_shares; item public.book_share_items; existing public.books; added jsonb:='[]'::jsonb; duplicate_count integer:=0; key text; chosen integer;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501';end if;
 -- Serialize acceptances and ordinary owner mutations. Existing-book reads
 -- deliberately take no row lock: UPDATE/DELETE can hold a row before their trigger.
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 select * into recommendation from public.book_shares s where s.id=share_id and s.recipient_user_id=actor for update;
 if recommendation.id is null or recommendation.status='ignored' then raise exception 'Recommendation unavailable' using errcode='42501';end if;
 if recommendation.status='accepted' then return jsonb_build_object('added','[]'::jsonb,'duplicates',0,'alreadyProcessed',true);end if;
 if positions is not null and (cardinality(positions)<1 or cardinality(positions)>20 or exists(select 1 from unnest(positions) n where n is null or n not between 1 and 20)) then raise exception 'Invalid selection' using errcode='22023';end if;
 select count(*) into chosen from public.book_share_items i where i.share_id=recommendation.id and (positions is null or i.position=any(positions));
 if chosen=0 or (positions is not null and chosen<>(select count(distinct n) from unnest(positions)n)) then raise exception 'Invalid selection' using errcode='22023';end if;
 for item in select * from public.book_share_items i where i.share_id=recommendation.id and (positions is null or i.position=any(positions)) order by i.position loop
  key:=social_private.book_key(item.book->>'isbn',item.book->>'title',item.book->>'author',item.book->>'publisher',item.book->>'language',item.book->>'publication_year',item.book->>'media_type',item.book->>'series',item.book->>'issue_number');
  if key is null then raise exception 'Invalid book identity' using errcode='22023';end if;
  select * into existing from public.books b where b.user_id=actor and b.social_canonical_key=key order by b.created_at,b.id limit 1;
  if existing.id is null then
   insert into public.books(user_id,title,author,isbn,publisher,language,publication_year,media_type,series,issue_number,status,is_read,recommendation_source)
   values(actor,item.book->>'title',coalesce(item.book->>'author','Unknown author'),nullif(item.book->>'isbn',''),nullif(item.book->>'publisher',''),nullif(item.book->>'language',''),nullif(item.book->>'publication_year',''),nullif(item.book->>'media_type',''),nullif(item.book->>'series',''),nullif(item.book->>'issue_number',''),'suggested',false,'friend')returning * into existing;
   added:=added||jsonb_build_array(to_jsonb(existing));
  else duplicate_count:=duplicate_count+1;end if;
  insert into social_private.accepted_items values(recommendation.id,item.position,actor,existing.id);
 end loop;
 update public.book_shares set status='accepted',responded_at=now()where id=recommendation.id;
 return jsonb_build_object('added',added,'duplicates',duplicate_count,'alreadyProcessed',false);
end $$;
revoke all on function social_private.accept_share(uuid,integer[]) from public,anon,authenticated;
grant execute on function social_private.accept_share(uuid,integer[]) to authenticated;
create function public.social_accept_share(share_id uuid,positions integer[] default null)returns jsonb
language sql security invoker set search_path='' as $$select social_private.accept_share(share_id,positions)$$;
revoke all on function public.social_accept_share(uuid,integer[]) from public,anon,authenticated;
grant execute on function public.social_accept_share(uuid,integer[]) to authenticated;
commit;
