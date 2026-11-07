-- Profile pages, second pass: a banner image, "added this year" and a library that can
-- be filtered (read state, search, sort) and paged by offset. Access rules are unchanged:
-- the same profile_access / profile_library_visible checks guard every function.
-- Banners are stored in the owner's own avatars folder (existing storage policies).
begin;
alter table public.profiles add column if not exists banner_path text not null default '';
alter table public.profiles add constraint profiles_banner_path_owner check (banner_path = '' or banner_path like user_id::text || '/%');

create or replace function public.reader_profile(handle text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid(); p public.profiles; access text; relation text := 'none'; result jsonb;
begin
 if handle is null or char_length(handle) > 64 then return null; end if;
 select * into p from public.profiles where lower(btrim(username)) = lower(btrim(handle)) limit 1;
 if p.user_id is null then return null; end if;
 access := social_private.profile_access(p.user_id, viewer);
 if access is null then return null; end if;
 if access = 'self' then relation := 'self';
 elsif viewer is not null then
  select case when f.status='accepted' then 'friend' when f.requester_user_id=viewer then 'sent' else 'received' end into relation
  from public.friendships f where viewer in(f.requester_user_id,f.recipient_user_id) and p.user_id in(f.requester_user_id,f.recipient_user_id) and f.status in('accepted','pending') limit 1;
  relation := coalesce(relation,'none');
 end if;
 result := jsonb_build_object('userId',p.user_id,'username',p.username,'avatarId',p.profile_avatar_id,
  'avatarRevision',case when nullif(p.avatar_path,'') is not null then md5(p.avatar_path) else null end,
  'bannerRevision',case when p.banner_path <> '' then md5(p.banner_path) else null end,
  'access',access,'relation',relation,'public',p.profile_public,'signedIn',viewer is not null);
 if access = 'limited' then return result; end if;
 return result || jsonb_build_object(
  'bio',p.bio,'memberSince',p.created_at,
  'libraryVisible',social_private.profile_library_visible(p.user_id, viewer),
  'stats',jsonb_build_object(
   'books',(select count(*) from public.books b where b.user_id=p.user_id and b.status::text<>'suggested'),
   'read',(select count(*) from public.books b where b.user_id=p.user_id and b.status::text<>'suggested' and b.is_read),
   'thisYear',(select count(*) from public.books b where b.user_id=p.user_id and b.status::text<>'suggested' and b.created_at >= date_trunc('year', now())),
   'friends',(select count(*) from public.friendships f where f.status='accepted' and p.user_id in(f.requester_user_id,f.recipient_user_id))),
  'favorites',coalesce((select jsonb_agg(social_private.profile_book(b) order by array_position(p.favorite_book_ids,b.id))
   from public.books b where b.user_id=p.user_id and b.id = any(p.favorite_book_ids)),'[]'::jsonb));
end $$;

drop function public.reader_profile_books(text,timestamptz,uuid);
create function public.reader_profile_books(handle text, read_filter text default 'all', search text default '', sort_by text default 'recent', page_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid(); owner uuid; pattern text;
begin
 if read_filter not in ('all','read','unread') or sort_by not in ('recent','title','author') or page_offset < 0 or page_offset > 20000 or char_length(coalesce(search,'')) > 80 then
  raise exception 'Invalid request' using errcode='22023';
 end if;
 select user_id into owner from public.profiles where lower(btrim(username)) = lower(btrim(handle)) limit 1;
 if owner is null or not social_private.profile_library_visible(owner, viewer) then raise exception 'Library unavailable' using errcode='42501'; end if;
 pattern := '%' || replace(replace(replace(lower(btrim(coalesce(search,''))),'\','\\'),'%','\%'),'_','\_') || '%';
 return coalesce((select jsonb_agg(social_private.profile_book(x) order by n) from (
  select b, row_number() over (order by
    case when sort_by='title' then lower(b.title) end, case when sort_by='author' then lower(b.author) end,
    b.created_at desc, b.id desc) n
  from public.books b
  where b.user_id=owner and b.status::text<>'suggested'
   and (read_filter='all' or b.is_read = (read_filter='read'))
   and (pattern = '%%' or lower(b.title) like pattern or lower(coalesce(b.author,'')) like pattern)
  order by n offset page_offset limit 48) page(x, n)),'[]'::jsonb);
end $$;
revoke all on function public.reader_profile_books(text,text,text,text,integer) from public;
grant execute on function public.reader_profile_books(text,text,text,text,integer) to anon, authenticated;

create or replace function social_private.profile_asset(reader_id uuid, owner_id uuid, kind text, book_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare picture text; source public.books;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Asset unavailable' using errcode='42501'; end if;
 if kind in ('avatar','banner') then
  if social_private.profile_access(owner_id, reader_id) is null then raise exception 'Asset unavailable' using errcode='42501'; end if;
  select case when kind='avatar' then avatar_path else banner_path end into picture from public.profiles where user_id = owner_id;
  if nullif(picture,'') is null then return null; end if;
  return jsonb_build_object('ownerId',owner_id,'bucket','avatars','path',picture,'public',(select p.profile_public from public.profiles p where p.user_id=owner_id));
 elsif kind = 'cover' then
  select * into source from public.books where id = book_id and user_id = owner_id;
  if source.id is null or not (social_private.profile_library_visible(owner_id, reader_id)
   or (coalesce(social_private.profile_access(owner_id, reader_id) in ('self','full'), false) and exists(select 1 from public.profiles p where p.user_id=owner_id and book_id = any(p.favorite_book_ids))))
  then raise exception 'Asset unavailable' using errcode='42501'; end if;
  if nullif(source.cover_path,'') is null then return null; end if;
  return jsonb_build_object('ownerId',owner_id,'bucket','book-covers','path',source.cover_path,'public',(select p.profile_public from public.profiles p where p.user_id=owner_id));
 end if;
 raise exception 'Invalid asset' using errcode='22023';
end $$;
commit;
