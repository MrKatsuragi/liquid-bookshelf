-- Reader profile pages (/u/username): a short bio, up to four favourite books and an
-- opt-in public link. Everything stays private by default: a profile is public only
-- when its owner turns profile_public on.
--
-- Who sees what:
--   * the owner: everything;
--   * anyone (signed out included) when profile_public: bio, favourites, counts, library;
--   * a friend: bio, favourites, counts; the library follows the existing per-friend
--     sharing (social_private.library_visible_to);
--   * another signed-in reader: name and picture only (already visible in friend search);
--   * signed out, not public: nothing (the page says it isn't available).
-- Book rows expose only title, author, read state, type and a cover reference; never
-- notes, lending details or storage paths.
begin;
alter table public.profiles
 add column if not exists bio text not null default '',
 add column if not exists favorite_book_ids uuid[] not null default '{}',
 add column if not exists profile_public boolean not null default false;
alter table public.profiles
 add constraint profiles_bio_length check (char_length(bio) <= 280),
 add constraint profiles_favorites_limit check (cardinality(favorite_book_ids) <= 4);

-- What the reader may see of owner's profile: 'self', 'full', 'limited' or null.
create function social_private.profile_access(owner_id uuid, reader_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select case
  when owner_id is null then null
  when reader_id = owner_id then 'self'
  when (select p.profile_public from public.profiles p where p.user_id = owner_id) then 'full'
  when reader_id is not null and exists(select 1 from public.friendships f where f.status='accepted' and owner_id in(f.requester_user_id,f.recipient_user_id) and reader_id in(f.requester_user_id,f.recipient_user_id)) then 'full'
  when reader_id is not null then 'limited'
  else null end
$$;
revoke all on function social_private.profile_access(uuid,uuid) from public, anon, authenticated;

create function social_private.profile_library_visible(owner_id uuid, reader_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select owner_id is not null and (reader_id = owner_id
  or coalesce((select p.profile_public from public.profiles p where p.user_id = owner_id), false)
  or (reader_id is not null and social_private.library_visible_to(owner_id, reader_id)))
$$;
revoke all on function social_private.profile_library_visible(uuid,uuid) from public, anon, authenticated;

-- A book as a profile shows it. External https covers are passed through; covers in
-- private storage get a revision the image route can serve; anything else has none.
create function social_private.profile_book(b public.books) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',b.id,'title',b.title,'author',b.author,'is_read',b.is_read,'media_type',b.media_type,'created_at',b.created_at,
  'cover_url',case when nullif(b.cover_path,'') is null and b.cover_url ~ '^https://' and b.cover_url !~ '/storage/v1/' then b.cover_url else null end,
  'cover_revision',case when nullif(b.cover_path,'') is not null then md5(b.cover_path||coalesce(b.updated_at::text,'')) else null end)
$$;
revoke all on function social_private.profile_book(public.books) from public, anon, authenticated;

create function public.reader_profile(handle text) returns jsonb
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
  'access',access,'relation',relation,'public',p.profile_public,'signedIn',viewer is not null);
 if access = 'limited' then return result; end if;
 return result || jsonb_build_object(
  'bio',p.bio,'memberSince',p.created_at,
  'libraryVisible',social_private.profile_library_visible(p.user_id, viewer),
  'stats',jsonb_build_object(
   'books',(select count(*) from public.books b where b.user_id=p.user_id and b.status::text<>'suggested'),
   'read',(select count(*) from public.books b where b.user_id=p.user_id and b.status::text<>'suggested' and b.is_read),
   'friends',(select count(*) from public.friendships f where f.status='accepted' and p.user_id in(f.requester_user_id,f.recipient_user_id))),
  'favorites',coalesce((select jsonb_agg(social_private.profile_book(b) order by array_position(p.favorite_book_ids,b.id))
   from public.books b where b.user_id=p.user_id and b.id = any(p.favorite_book_ids)),'[]'::jsonb));
end $$;
revoke all on function public.reader_profile(text) from public;
grant execute on function public.reader_profile(text) to anon, authenticated;

create function public.reader_profile_books(handle text, before_created timestamptz default null, before_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid(); owner uuid;
begin
 if (before_created is null) <> (before_id is null) then raise exception 'Invalid cursor' using errcode='22023'; end if;
 select user_id into owner from public.profiles where lower(btrim(username)) = lower(btrim(handle)) limit 1;
 if owner is null or not social_private.profile_library_visible(owner, viewer) then raise exception 'Library unavailable' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(social_private.profile_book(b) order by b.created_at desc, b.id desc) from public.books b where b.id in (
  select x.id from public.books x where x.user_id=owner and x.status::text<>'suggested' and (before_created is null or (x.created_at,x.id)<(before_created,before_id))
  order by x.created_at desc, x.id desc limit 48)),'[]'::jsonb);
end $$;
revoke all on function public.reader_profile_books(text,timestamptz,uuid) from public;
grant execute on function public.reader_profile_books(text,timestamptz,uuid) to anon, authenticated;

-- Storage location of a profile picture or cover for the image route (service role only).
create function social_private.profile_asset(reader_id uuid, owner_id uuid, kind text, book_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare avatar text; source public.books;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Asset unavailable' using errcode='42501'; end if;
 if kind = 'avatar' then
  if social_private.profile_access(owner_id, reader_id) is null then raise exception 'Asset unavailable' using errcode='42501'; end if;
  select avatar_path into avatar from public.profiles where user_id = owner_id;
  if nullif(avatar,'') is null then return null; end if;
  return jsonb_build_object('ownerId',owner_id,'bucket','avatars','path',avatar,'public',(select p.profile_public from public.profiles p where p.user_id=owner_id));
 elsif kind = 'cover' then
  select * into source from public.books where id = book_id and user_id = owner_id;
  if source.id is null or not (social_private.profile_library_visible(owner_id, reader_id)
   or (social_private.profile_access(owner_id, reader_id) in ('self','full') and exists(select 1 from public.profiles p where p.user_id=owner_id and book_id = any(p.favorite_book_ids))))
  then raise exception 'Asset unavailable' using errcode='42501'; end if;
  if nullif(source.cover_path,'') is null then return null; end if;
  return jsonb_build_object('ownerId',owner_id,'bucket','book-covers','path',source.cover_path,'public',(select p.profile_public from public.profiles p where p.user_id=owner_id));
 end if;
 raise exception 'Invalid asset' using errcode='22023';
end $$;
revoke all on function social_private.profile_asset(uuid,uuid,text,uuid) from public, anon, authenticated;
grant execute on function social_private.profile_asset(uuid,uuid,text,uuid) to service_role;
create function public.profile_asset(reader_id uuid, owner_id uuid, kind text, book_id uuid default null) returns jsonb
language sql security invoker set search_path='' as $$select social_private.profile_asset(reader_id, owner_id, kind, book_id)$$;
revoke all on function public.profile_asset(uuid,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.profile_asset(uuid,uuid,text,uuid) to service_role;
commit;
