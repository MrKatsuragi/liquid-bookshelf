-- Profile pictures are public to signed-in readers (like a username), so people can
-- recognise each other in friend search before sending a request. Only the avatar
-- branch changes; library, share and accepted-cover access keep their checks.
begin;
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
   if exists(select 1 from public.friendships f where f.status='accepted'and actor in(f.requester_user_id,f.recipient_user_id)and target in(f.requester_user_id,f.recipient_user_id))and exists(select 1 from public.social_preferences p where p.user_id=target and p.library_visible)then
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
