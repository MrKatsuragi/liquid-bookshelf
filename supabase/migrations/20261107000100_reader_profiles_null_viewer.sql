-- Fix: for a signed-out viewer (reader_id null) profile_library_visible returned NULL,
-- not false, so `not profile_library_visible(...)` in reader_profile_books and
-- profile_asset never raised and a private library could be read without signing in.
-- Every branch is now null-safe and the result is always true or false.
begin;
create or replace function social_private.profile_library_visible(owner_id uuid, reader_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(owner_id is not null and (
  (reader_id is not null and reader_id = owner_id)
  or coalesce((select p.profile_public from public.profiles p where p.user_id = owner_id), false)
  or (reader_id is not null and coalesce(social_private.library_visible_to(owner_id, reader_id), false))), false)
$$;
revoke all on function social_private.profile_library_visible(uuid,uuid) from public, anon, authenticated;
commit;
