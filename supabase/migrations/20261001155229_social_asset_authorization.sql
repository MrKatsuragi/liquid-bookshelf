begin;
-- Only the server service role may resolve private file descriptors. The HTTP
-- handler supplies reader_id from a freshly validated session, never user input.
create function social_private.asset(reader_id uuid,kind text,target_id uuid,book_id uuid default null,item_position integer default null)returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare source public.books; avatar text; owner uuid; bucket text;
begin
 if auth.role()<>'service_role' or auth.role() is null or reader_id is null or not exists(select 1 from auth.users where id=reader_id)then raise exception 'Asset unavailable' using errcode='42501';end if;
 if kind='avatar' then
  if reader_id<>target_id and not exists(select 1 from public.friendships f where reader_id in(f.requester_user_id,f.recipient_user_id)and target_id in(f.requester_user_id,f.recipient_user_id))and not exists(select 1 from public.book_shares s where reader_id in(s.sender_user_id,s.recipient_user_id)and target_id in(s.sender_user_id,s.recipient_user_id))then raise exception 'Asset unavailable' using errcode='42501';end if;
  select avatar_path into avatar from public.profiles where user_id=target_id;
  if avatar is null then return null;end if;
  return jsonb_build_object('ownerId',target_id,'bucket','avatars','path',avatar,'revision',md5(avatar));
 elsif kind='library' then
  if not exists(select 1 from public.friendships f where f.status='accepted'and reader_id in(f.requester_user_id,f.recipient_user_id)and target_id in(f.requester_user_id,f.recipient_user_id))or not exists(select 1 from public.social_preferences p where p.user_id=target_id and p.library_visible)then raise exception 'Asset unavailable' using errcode='42501';end if;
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
revoke all on function social_private.asset(uuid,text,uuid,uuid,integer) from public,anon,authenticated;
grant usage on schema social_private to service_role;
grant execute on function social_private.asset(uuid,text,uuid,uuid,integer) to service_role;
create function public.social_asset(reader_id uuid,kind text,target_id uuid,book_id uuid default null,item_position integer default null)returns jsonb
language sql security invoker set search_path='' as $$select social_private.asset(reader_id,kind,target_id,book_id,item_position)$$;
revoke all on function public.social_asset(uuid,text,uuid,uuid,integer)from public,anon,authenticated;
grant execute on function public.social_asset(uuid,text,uuid,uuid,integer)to service_role;
commit;
