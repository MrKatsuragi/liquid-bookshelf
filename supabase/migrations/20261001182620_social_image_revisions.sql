begin;
-- Safe cache versions only. Paths, URLs and owners stay in the server-only
-- descriptor resolver. Every reference is authorized for auth.uid() here.
create function social_private.image_revisions(refs jsonb) returns jsonb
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
   if actor=target or exists(select 1 from public.friendships f where actor in(f.requester_user_id,f.recipient_user_id) and target in(f.requester_user_id,f.recipient_user_id))or exists(select 1 from public.book_shares s where actor in(s.sender_user_id,s.recipient_user_id)and target in(s.sender_user_id,s.recipient_user_id))then
    select p.avatar_path into avatar from public.profiles p where p.user_id=target;
    if nullif(avatar,'')is not null then revision:=md5(avatar);end if;
   end if;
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
  -- Echo only typed reference fields, never arbitrary caller JSON or descriptors.
  output:=output||jsonb_build_array(jsonb_build_object('kind',kind,'target',target,'book',case when kind='library' then book else null end,'position',case when kind='share' then requested_position else null end,'revision',revision));
 end loop;
 return output;
end $$;
revoke all on function social_private.image_revisions(jsonb) from public,anon,authenticated;
grant execute on function social_private.image_revisions(jsonb) to authenticated;
create function public.social_image_revisions(refs jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$select social_private.image_revisions(refs)$$;
revoke all on function public.social_image_revisions(jsonb) from public,anon,authenticated;
grant execute on function public.social_image_revisions(jsonb) to authenticated;
commit;