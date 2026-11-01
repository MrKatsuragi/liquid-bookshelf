begin;
create or replace function social_private.accept_share(share_id uuid,positions integer[] default null)returns jsonb
 language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); recommendation public.book_shares; item public.book_share_items; existing public.books; added jsonb:='[]'::jsonb; duplicate_count integer:=0; key text; chosen integer;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501';end if;
 -- Serialize acceptances and ordinary owner mutations. Existing-book reads
 -- deliberately take no row lock: UPDATE/DELETE can hold a row before their trigger.
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 select * into recommendation from public.book_shares s where s.id=share_id and s.recipient_user_id=actor for update;
 if recommendation.id is null or recommendation.status='ignored' then raise exception 'Recommendation unavailable' using errcode='42501';end if;
 if recommendation.status='accepted' then
  -- Recover the current recipient-owned rows after a lost response. No writes,
  -- original snapshot replay or resurrection of deleted books occur on retry.
  return jsonb_build_object('added','[]'::jsonb,'recovered',(
   select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at,b.id),'[]'::jsonb)
   from public.books b where b.user_id=actor and exists(
    select 1 from social_private.accepted_items a where a.share_id=recommendation.id and a.recipient_user_id=actor and a.book_id=b.id
   )
  ),'duplicates',0,'alreadyProcessed',true);
 end if;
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

commit;
