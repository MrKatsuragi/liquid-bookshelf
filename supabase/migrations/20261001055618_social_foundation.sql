begin;
-- Local implementation draft. Do not apply to hosted Supabase until reviewed.
create schema if not exists social_private;
revoke all on schema social_private from public, anon;
create table public.friendships (
 id uuid primary key default gen_random_uuid(),
 requester_user_id uuid not null references auth.users(id) on delete cascade,
 recipient_user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted')),
 created_at timestamptz not null default now(), accepted_at timestamptz,
 check(requester_user_id<>recipient_user_id),
 check((status='pending' and accepted_at is null) or (status='accepted' and accepted_at is not null))
);
create unique index friendships_pair on public.friendships(least(requester_user_id,recipient_user_id),greatest(requester_user_id,recipient_user_id));
create index friendships_recipient on public.friendships(recipient_user_id,status,created_at desc);
create index friendships_requester on public.friendships(requester_user_id,status,created_at desc);
alter table public.friendships enable row level security;
revoke all on public.friendships from public, anon, authenticated;
grant select on public.friendships to authenticated;
create policy friendships_participants on public.friendships for select to authenticated
 using((select auth.uid()) in (requester_user_id,recipient_user_id));
create table public.social_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 library_visible boolean not null default false
);
alter table public.social_preferences enable row level security;
revoke all on public.social_preferences from public,anon,authenticated;
grant select,insert,update on public.social_preferences to authenticated;
create policy preferences_read on public.social_preferences for select to authenticated using(user_id=(select auth.uid()));
create policy preferences_insert on public.social_preferences for insert to authenticated with check(user_id=(select auth.uid()));
create policy preferences_update on public.social_preferences for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create table social_private.request_limits(user_id uuid primary key references auth.users(id) on delete cascade,day date not null,total integer not null);
revoke all on social_private.request_limits from public,anon,authenticated;

-- Only this private transaction may change friendship state. Clients cannot
-- accept their own outgoing request, spoof users, or edit participant IDs.
create function social_private.friendship_action(action text,target_id uuid) returns uuid
 language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); found public.friendships; allowed_count integer;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501';end if;
 if action='request' then
  if target_id=actor or not exists(select 1 from public.profiles where user_id=target_id and nullif(btrim(username),'') is not null) then raise exception 'Invalid recipient' using errcode='22023';end if;
  select * into found from public.friendships where least(requester_user_id,recipient_user_id)=least(actor,target_id) and greatest(requester_user_id,recipient_user_id)=greatest(actor,target_id);
  if found.id is not null then return found.id;end if;
  insert into social_private.request_limits values(actor,current_date,1) on conflict(user_id) do update set day=current_date,total=case when social_private.request_limits.day=current_date then social_private.request_limits.total+1 else 1 end returning total into allowed_count;
  if allowed_count>20 then raise exception 'Daily request limit reached' using errcode='P0001';end if;
  insert into public.friendships(requester_user_id,recipient_user_id) values(actor,target_id) on conflict do nothing returning * into found;
  if found.id is null then select * into found from public.friendships where least(requester_user_id,recipient_user_id)=least(actor,target_id) and greatest(requester_user_id,recipient_user_id)=greatest(actor,target_id);end if;
  return found.id;
 end if;
 select * into found from public.friendships where id=target_id and actor in (requester_user_id,recipient_user_id) for update;
 if found.id is null then raise exception 'Request unavailable' using errcode='42501';end if;
 if action='accept' and found.recipient_user_id=actor then
  if found.status='pending' then update public.friendships set status='accepted',accepted_at=now() where id=found.id;end if;
 elsif action='ignore' and found.recipient_user_id=actor and found.status='pending' then delete from public.friendships where id=found.id;
 elsif action='cancel' and found.requester_user_id=actor and found.status='pending' then delete from public.friendships where id=found.id;
 elsif action='remove' and found.status='accepted' then delete from public.friendships where id=found.id;
 else raise exception 'Action denied' using errcode='42501';end if;
 return found.id;
end $$;
revoke all on function social_private.friendship_action(text,uuid) from public,anon,authenticated;
grant usage on schema social_private to authenticated;
grant execute on function social_private.friendship_action(text,uuid) to authenticated;
create function public.social_friendship_action(action text,target_id uuid) returns uuid
 language sql security invoker set search_path='' as $$select social_private.friendship_action(action,target_id)$$;
revoke all on function public.social_friendship_action(text,uuid) from public,anon,authenticated;
grant execute on function public.social_friendship_action(text,uuid) to authenticated;

-- Exact public identity projection. No email, avatar paths, admin or auth data.
create function social_private.search_users(query text) returns table(user_id uuid,username text,profile_avatar_id text)
 language sql stable security definer set search_path='' as $$
 select p.user_id,p.username,p.profile_avatar_id from public.profiles p
 where auth.uid() is not null and p.user_id<>auth.uid() and char_length(btrim(query)) between 3 and 32
 and lower(p.username) like replace(replace(replace(lower(btrim(query)),E'\\',E'\\\\'),'%',E'\\%'),'_',E'\\_') || '%'
 order by lower(p.username),p.user_id limit 20
$$;
revoke all on function social_private.search_users(text) from public,anon,authenticated;
grant execute on function social_private.search_users(text) to authenticated;
create function public.social_search_users(query text) returns table(user_id uuid,username text,profile_avatar_id text)
 language sql stable security invoker set search_path='' as $$select * from social_private.search_users(query)$$;
revoke all on function public.social_search_users(text) from public,anon,authenticated;
grant execute on function public.social_search_users(text) to authenticated;

-- Paginated metadata only. Friendship + current privacy setting are checked on
-- every call. No book write or private Storage policy is granted to friends.
create function social_private.friend_library(friend_id uuid,before_created timestamptz default null,before_id uuid default null)
 returns table(id uuid,title text,author text,is_read boolean,status text,created_at timestamptz)
 language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or friend_id=auth.uid() or not exists(select 1 from public.friendships f where f.status='accepted' and auth.uid() in(f.requester_user_id,f.recipient_user_id) and friend_id in(f.requester_user_id,f.recipient_user_id)) or not exists(select 1 from public.social_preferences p where p.user_id=friend_id and p.library_visible) then
  raise exception 'Library unavailable' using errcode='42501';
 end if;
 if (before_created is null)<>(before_id is null) then raise exception 'Invalid cursor' using errcode='22023';end if;
 return query select b.id,b.title,b.author,b.is_read,b.status::text,b.created_at from public.books b where b.user_id=friend_id and (before_created is null or (b.created_at,b.id)<(before_created,before_id)) order by b.created_at desc,b.id desc limit 40;
end $$;
revoke all on function social_private.friend_library(uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function social_private.friend_library(uuid,timestamptz,uuid) to authenticated;
create function public.social_friend_library(friend_id uuid,before_created timestamptz default null,before_id uuid default null)
 returns table(id uuid,title text,author text,is_read boolean,status text,created_at timestamptz)
 language sql stable security invoker set search_path='' as $$select * from social_private.friend_library(friend_id,before_created,before_id)$$;
revoke all on function public.social_friend_library(uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.social_friend_library(uuid,timestamptz,uuid) to authenticated;

commit;
