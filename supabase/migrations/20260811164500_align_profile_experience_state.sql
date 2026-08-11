alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists last_seen_release text;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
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
exception when others then
  raise warning 'handle_new_user profile creation failed for %: %', new.id, sqlerrm;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
