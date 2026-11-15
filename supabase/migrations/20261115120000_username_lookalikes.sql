-- Usernames that only differ by 0/o or 1/l look the same on screen (0xiYGeN and OxiYGeN), so treat them as one name:
-- a look-alike of an existing username can't be taken, and signing in with either spelling finds its owner.
-- The existing case-insensitive index (profiles_username_ci_key) stays; this one is stricter.

create or replace function public.username_key(value text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select translate(lower(btrim(value)), '01', 'ol');
$$;

create unique index if not exists profiles_username_lookalike_key
on public.profiles (public.username_key(username))
where username is not null and btrim(username) <> '';

create or replace function public.resolve_username_user_id(input_username text)
returns uuid
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select user_id
  from public.profiles
  where public.username_key(username) = public.username_key(input_username)
    and username is not null
    and btrim(username) <> ''
  limit 1;
$$;

revoke all on function public.resolve_username_user_id(text) from public, anon, authenticated;
grant execute on function public.resolve_username_user_id(text) to service_role;
