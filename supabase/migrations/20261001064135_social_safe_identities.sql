begin;
-- Hydrate only identities already related to the caller. Private profile fields
-- and Storage paths are never returned through this public projection.
create function social_private.identities(user_ids uuid[])
returns table(user_id uuid,username text,profile_avatar_id text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501';end if;
 if user_ids is null or cardinality(user_ids)>100 or exists(select 1 from unnest(user_ids) n where n is null)then raise exception 'Invalid identities' using errcode='22023';end if;
 return query select p.user_id,p.username,p.profile_avatar_id from public.profiles p
 where p.user_id=any(user_ids) and p.user_id<>auth.uid() and (
 exists(select 1 from public.friendships f where auth.uid() in(f.requester_user_id,f.recipient_user_id)and p.user_id in(f.requester_user_id,f.recipient_user_id))
 or exists(select 1 from public.book_shares s where auth.uid() in(s.sender_user_id,s.recipient_user_id)and p.user_id in(s.sender_user_id,s.recipient_user_id)))
 order by p.user_id;
end $$;
revoke all on function social_private.identities(uuid[]) from public,anon,authenticated;
grant execute on function social_private.identities(uuid[]) to authenticated;
create function public.social_identities(user_ids uuid[])
returns table(user_id uuid,username text,profile_avatar_id text)
language sql security invoker set search_path='' as $$select * from social_private.identities(user_ids)$$;
revoke all on function public.social_identities(uuid[]) from public,anon,authenticated;
grant execute on function public.social_identities(uuid[]) to authenticated;
commit;
