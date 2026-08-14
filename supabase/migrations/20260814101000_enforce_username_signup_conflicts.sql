create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (user_id, username, profile_avatar_id, onboarding_completed_at, last_seen_release)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'profileAvatarId', new.raw_user_meta_data ->> 'profile_avatar_id')), ''),
    null,
    '2.0.0'
  )
  on conflict (user_id) do nothing;
  return new;
exception
  when unique_violation then
    raise;
  when others then
    raise warning 'handle_new_user profile creation failed for %: %', new.id, sqlerrm;
    return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.resolve_username_user_id(input_username text)
returns uuid
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select user_id
  from public.profiles
  where lower(btrim(username)) = lower(btrim(input_username))
    and username is not null
    and btrim(username) <> ''
  limit 1;
$$;

revoke all on function public.resolve_username_user_id(text) from public, anon, authenticated;
grant execute on function public.resolve_username_user_id(text) to service_role;
