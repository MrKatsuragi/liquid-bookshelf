-- Library sharing per friend instead of one switch for all friends.
-- A row in library_shares is the owner's explicit choice for one friend. Without a row
-- the owner's old global setting still applies (and off when they never set one), so
-- existing friendships keep exactly what they had and older app versions behave as
-- before. The app writes a shared row when a new friendship is made (default on).
begin;
create table public.library_shares (
 owner_user_id uuid not null references auth.users(id) on delete cascade,
 friend_user_id uuid not null references auth.users(id) on delete cascade,
 visible boolean not null,
 updated_at timestamptz not null default now(),
 primary key (owner_user_id, friend_user_id),
 constraint library_shares_not_self check (owner_user_id <> friend_user_id)
);
create index library_shares_friend on public.library_shares(friend_user_id);
alter table public.library_shares enable row level security;
revoke all on public.library_shares from public, anon, authenticated;
grant select, insert, update on public.library_shares to authenticated;
create policy library_shares_read on public.library_shares for select to authenticated using (owner_user_id = (select auth.uid()));
create policy library_shares_insert on public.library_shares for insert to authenticated with check (owner_user_id = (select auth.uid()));
create policy library_shares_update on public.library_shares for update to authenticated using (owner_user_id = (select auth.uid())) with check (owner_user_id = (select auth.uid()));

-- Whether reader may see owner's library: an accepted friendship, then the per-friend
-- choice, then the owner's global setting, then private.
create function social_private.library_visible_to(owner_id uuid, reader_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select owner_id is not null and reader_id is not null and owner_id <> reader_id
  and exists(select 1 from public.friendships f where f.status='accepted' and owner_id in(f.requester_user_id,f.recipient_user_id) and reader_id in(f.requester_user_id,f.recipient_user_id))
  and coalesce(
   (select s.visible from public.library_shares s where s.owner_user_id=owner_id and s.friend_user_id=reader_id),
   (select p.library_visible from public.social_preferences p where p.user_id=owner_id),
   false)
$$;
revoke all on function social_private.library_visible_to(uuid,uuid) from public, anon, authenticated;

create or replace function social_private.friend_library(friend_id uuid,before_created timestamptz default null,before_id uuid default null)
 returns table(id uuid,title text,author text,is_read boolean,status text,created_at timestamptz)
 language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or friend_id=auth.uid() or not exists(select 1 from public.friendships f where f.status='accepted' and auth.uid() in(f.requester_user_id,f.recipient_user_id) and friend_id in(f.requester_user_id,f.recipient_user_id)) or not social_private.library_visible_to(friend_id,auth.uid()) then
  raise exception 'Library unavailable' using errcode='42501';
 end if;
 if (before_created is null)<>(before_id is null) then raise exception 'Invalid cursor' using errcode='22023';end if;
 return query select b.id,b.title,b.author,b.is_read,b.status::text,b.created_at from public.books b where b.user_id=friend_id and (before_created is null or (b.created_at,b.id)<(before_created,before_id)) order by b.created_at desc,b.id desc limit 40;
end $$;

create or replace function social_private.asset(reader_id uuid,kind text,target_id uuid,book_id uuid default null,item_position integer default null)returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare source public.books; avatar text;
begin
 if auth.role()<>'service_role' or auth.role() is null or reader_id is null or not exists(select 1 from auth.users where id=reader_id)then raise exception 'Asset unavailable' using errcode='42501';end if;
 if kind='avatar' then
  select avatar_path into avatar from public.profiles where user_id=target_id;
  if avatar is null then return null;end if;
  return jsonb_build_object('ownerId',target_id,'bucket','avatars','path',avatar,'revision',md5(avatar));
 elsif kind='library' then
  if not exists(select 1 from public.friendships f where f.status='accepted'and reader_id in(f.requester_user_id,f.recipient_user_id)and target_id in(f.requester_user_id,f.recipient_user_id))or not social_private.library_visible_to(target_id,reader_id)then raise exception 'Asset unavailable' using errcode='42501';end if;
  select * into source from public.books where id=book_id and user_id=target_id;
 elsif kind='share' then
  select b.* into source from public.book_shares s join public.book_share_items i on i.share_id=s.id join public.books b on b.id=(i.book->>'sourceBookId')::uuid and b.user_id=s.sender_user_id
  where s.id=target_id and s.recipient_user_id=reader_id and s.status in('pending','accepted')and i.position=item_position;
 elsif kind='accepted' then
  if not exists(select 1 from public.books b where b.id=target_id and b.user_id=reader_id and b.recommendation_source='friend')then raise exception 'Asset unavailable' using errcode='42501';end if;
  select b.* into source from social_private.accepted_items a join public.book_shares s on s.id=a.share_id join public.book_share_items i on i.share_id=a.share_id and i.position=a.position join public.books b on b.id=(i.book->>'sourceBookId')::uuid and b.user_id=s.sender_user_id
  where a.book_id=target_id and a.recipient_user_id=reader_id and s.recipient_user_id=reader_id and s.status='accepted'order by s.created_at,s.id limit 1;
 else raise exception 'Invalid asset' using errcode='22023';end if;
 if source.id is null then raise exception 'Asset unavailable' using errcode='42501';end if;
 if nullif(source.cover_path,'') is null and nullif(source.cover_url,'') is null then return null;end if;
 return jsonb_build_object('ownerId',source.user_id,'bucket','book-covers','path',source.cover_path,'externalUrl',case when nullif(source.cover_path,'') is null then source.cover_url else null end,'revision',md5(coalesce(nullif(source.cover_path,''),source.cover_url,'')));
end $$;

create or replace function social_private.image_revisions(refs jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ref jsonb; source public.books; avatar text; target uuid; book uuid; requested_position integer; output jsonb:='[]'::jsonb; revision text; kind text;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501';end if;
 if refs is null or jsonb_typeof(refs)<>'array' then raise exception 'Invalid images' using errcode='22023';end if;
 if jsonb_array_length(refs)>500 then raise exception 'Invalid images' using errcode='22023';end if;
 for ref in select value from jsonb_array_elements(refs) loop
  source:=null;avatar:=null;revision:=null;target:=(ref->>'target')::uuid;kind:=ref->>'kind';
  if target is null then raise exception 'Invalid image' using errcode='22023';end if;
  if kind='avatar' then
   select p.avatar_path into avatar from public.profiles p where p.user_id=target;
   if nullif(avatar,'')is not null then revision:=md5(avatar);end if;
  elsif kind='library' then
   book:=(ref->>'book')::uuid;
   if exists(select 1 from public.friendships f where f.status='accepted'and actor in(f.requester_user_id,f.recipient_user_id)and target in(f.requester_user_id,f.recipient_user_id))and social_private.library_visible_to(target,actor)then
    select b.* into source from public.books b where b.id=book and b.user_id=target;
   end if;
  elsif kind='share' then
   requested_position:=(ref->>'position')::integer;
   if requested_position is null or requested_position<1 or requested_position>20 then raise exception 'Invalid image' using errcode='22023';end if;
   select b.* into source from public.book_shares s join public.book_share_items i on i.share_id=s.id join public.books b on b.id=(i.book->>'sourceBookId')::uuid and b.user_id=s.sender_user_id
   where s.id=target and s.recipient_user_id=actor and s.status in('pending','accepted')and i.position=requested_position;
  elsif kind='accepted' then
   if exists(select 1 from public.books b where b.id=target and b.user_id=actor and b.recommendation_source='friend')then
    select b.* into source from social_private.accepted_items a join public.book_shares s on s.id=a.share_id join public.book_share_items i on i.share_id=a.share_id and i.position=a.position join public.books b on b.id=(i.book->>'sourceBookId')::uuid and b.user_id=s.sender_user_id
    where a.book_id=target and a.recipient_user_id=actor and s.recipient_user_id=actor and s.status='accepted'order by s.created_at,s.id limit 1;
   end if;
  else raise exception 'Invalid image' using errcode='22023';end if;
  if source.id is not null and (nullif(source.cover_path,'')is not null or nullif(source.cover_url,'')is not null)then
   revision:=md5(coalesce(nullif(source.cover_path,''),source.cover_url,'')||coalesce(source.updated_at::text,''));
  end if;
  output:=output||jsonb_build_array(jsonb_build_object('kind',kind,'target',target,'book',case when kind='library' then book else null end,'position',case when kind='share' then requested_position else null end,'revision',revision));
 end loop;
 return output;
end $$;
commit;
