begin;
create index friendships_requester_page on public.friendships(requester_user_id,created_at desc,id desc);
create index friendships_recipient_page on public.friendships(recipient_user_id,created_at desc,id desc);
-- Relationship context is scoped to the caller, not a public friendship graph.
create function social_private.search_readers(query text)
returns table(user_id uuid,username text,profile_avatar_id text,friendship_id uuid,friendship_status text,requester_user_id uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501';end if;
 return query select p.user_id,p.username,p.profile_avatar_id,f.id,f.status,f.requester_user_id
 from social_private.search_users(query) p left join public.friendships f
 on auth.uid() in(f.requester_user_id,f.recipient_user_id)and p.user_id in(f.requester_user_id,f.recipient_user_id)
 order by lower(p.username),p.user_id;
end $$;
revoke all on function social_private.search_readers(text) from public,anon,authenticated;
grant execute on function social_private.search_readers(text) to authenticated;
create function public.social_search_readers(query text)
returns table(user_id uuid,username text,profile_avatar_id text,friendship_id uuid,friendship_status text,requester_user_id uuid)
language sql stable security invoker set search_path='' as $$select * from social_private.search_readers(query)$$;
revoke all on function public.social_search_readers(text) from public,anon,authenticated;
grant execute on function public.social_search_readers(text) to authenticated;
commit;
