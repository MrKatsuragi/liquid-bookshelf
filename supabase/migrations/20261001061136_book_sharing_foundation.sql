begin;
-- Unpublished foundation: Inbox acceptance into the library is a later change.
create table public.book_shares(
 id uuid primary key default gen_random_uuid(),
 sender_user_id uuid not null references auth.users(id) on delete cascade,
 recipient_user_id uuid not null references auth.users(id) on delete cascade,
 message text not null default '' check(char_length(message)<=400),
 status text not null default 'pending' check(status in('pending','ignored','accepted')),
 created_at timestamptz not null default now(),responded_at timestamptz,
 check(sender_user_id<>recipient_user_id)
);
create index book_shares_inbox on public.book_shares(recipient_user_id,status,created_at desc,id desc);
create index book_shares_sent on public.book_shares(sender_user_id,created_at desc);
create table public.book_share_items(
 share_id uuid not null references public.book_shares(id) on delete cascade,
 position smallint not null check(position between 1 and 20),
 book jsonb not null,
 primary key(share_id,position)
);
alter table public.book_shares enable row level security;
alter table public.book_share_items enable row level security;
revoke all on public.book_shares,public.book_share_items from public,anon,authenticated;
grant select on public.book_shares,public.book_share_items to authenticated;
create policy shares_participants on public.book_shares for select to authenticated using((select auth.uid()) in(sender_user_id,recipient_user_id));
create policy share_items_participants on public.book_share_items for select to authenticated using(exists(select 1 from public.book_shares s where s.id=share_id and (select auth.uid()) in(s.sender_user_id,s.recipient_user_id)));
create table social_private.share_limits(user_id uuid primary key references auth.users(id) on delete cascade,day date not null,total integer not null);
revoke all on social_private.share_limits from public,anon,authenticated;
create function social_private.send_share(recipient_id uuid,book_ids uuid[],note text) returns uuid
 language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();share_id uuid;requested integer;owned integer;allowed_count integer;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501';end if;
 requested:=cardinality(book_ids);
 if requested is null or requested<1 or requested>20 or char_length(coalesce(note,''))>400 or requested<>(select count(distinct id) from unnest(book_ids) id) then raise exception 'Invalid share' using errcode='22023';end if;
 if actor=recipient_id then raise exception 'Friend unavailable' using errcode='42501';end if;
 perform id from public.friendships f where f.status='accepted' and actor in(f.requester_user_id,f.recipient_user_id) and recipient_id in(f.requester_user_id,f.recipient_user_id) for share;
 if not found then raise exception 'Friend unavailable' using errcode='42501';end if;
 -- Freeze rows during snapshot creation. Metadata is read from owned books,
 -- never accepted from a browser-supplied snapshot or another user's shelf.
 perform id from public.books where user_id=actor and id=any(book_ids) for share;
 select count(*) into owned from public.books where user_id=actor and id=any(book_ids);
 if owned<>requested then raise exception 'Book unavailable' using errcode='42501';end if;
 insert into social_private.share_limits values(actor,current_date,1) on conflict(user_id) do update set day=current_date,total=case when social_private.share_limits.day=current_date then social_private.share_limits.total+1 else 1 end returning total into allowed_count;
 if allowed_count>10 then raise exception 'Daily sharing limit reached' using errcode='P0001';end if;
 insert into public.book_shares(sender_user_id,recipient_user_id,message)values(actor,recipient_id,coalesce(note,''))returning id into share_id;
 insert into public.book_share_items(share_id,position,book)
 select share_id,selected.position::smallint,jsonb_build_object('sourceBookId',b.id,'title',left(b.title,300),'author',left(b.author,300),'isbn',left(b.isbn,64),'publisher',left(b.publisher,200),'language',b.language,'publication_year',b.publication_year,'media_type',b.media_type,'series',left(b.series,500),'issue_number',b.issue_number)
 from unnest(book_ids) with ordinality selected(id,position)join public.books b on b.id=selected.id and b.user_id=actor;
 return share_id;
end $$;
revoke all on function social_private.send_share(uuid,uuid[],text) from public,anon,authenticated;
grant execute on function social_private.send_share(uuid,uuid[],text) to authenticated;
create function public.social_send_share(recipient_id uuid,book_ids uuid[],note text default '')returns uuid
 language sql security invoker set search_path='' as $$select social_private.send_share(recipient_id,book_ids,note)$$;
revoke all on function public.social_send_share(uuid,uuid[],text)from public,anon,authenticated;
grant execute on function public.social_send_share(uuid,uuid[],text)to authenticated;
create function social_private.ignore_share(share_id uuid)returns uuid
 language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501';end if;
 update public.book_shares set status='ignored',responded_at=coalesce(responded_at,now())where id=share_id and recipient_user_id=auth.uid() and status in('pending','ignored');
 if not found then raise exception 'Recommendation unavailable' using errcode='42501';end if;
 return share_id;
end $$;
revoke all on function social_private.ignore_share(uuid)from public,anon,authenticated;
grant execute on function social_private.ignore_share(uuid)to authenticated;
create function public.social_ignore_share(share_id uuid)returns uuid
 language sql security invoker set search_path='' as $$select social_private.ignore_share(share_id)$$;
revoke all on function public.social_ignore_share(uuid)from public,anon,authenticated;
grant execute on function public.social_ignore_share(uuid)to authenticated;
commit;
