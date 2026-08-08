create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  avatar_path text,
  profile_avatar_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_avatar_path_not_data check (avatar_path is null or avatar_path !~* '^(data:image/|blob:)')
);

create index if not exists profiles_profile_avatar_id_idx on public.profiles (profile_avatar_id);

alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own profile" on public.profiles;
create policy "Users can add their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.profiles to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, username, profile_avatar_id)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'profileAvatarId', new.raw_user_meta_data ->> 'profile_avatar_id')), '')
  )
  on conflict (user_id) do nothing;
  return new;
exception when others then
  raise warning 'handle_new_user profile creation failed for %: %', new.id, sqlerrm;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

insert into public.profiles (user_id, username, profile_avatar_id)
select
  id,
  nullif(btrim(raw_user_meta_data ->> 'username'), ''),
  nullif(btrim(coalesce(raw_user_meta_data ->> 'profileAvatarId', raw_user_meta_data ->> 'profile_avatar_id')), '')
from auth.users
on conflict (user_id) do update set
  username = coalesce(public.profiles.username, excluded.username),
  profile_avatar_id = coalesce(public.profiles.profile_avatar_id, excluded.profile_avatar_id),
  updated_at = now();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can read their own avatar files" on storage.objects;
create policy "Users can read their own avatar files"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can upload their own avatar files" on storage.objects;
create policy "Users can upload their own avatar files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can update their own avatar files" on storage.objects;
create policy "Users can update their own avatar files"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can delete their own avatar files" on storage.objects;
create policy "Users can delete their own avatar files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

update auth.users
set raw_user_meta_data =
  raw_user_meta_data
  - 'profileImage'
  - 'profile_image'
  - 'avatarData'
  - 'avatar_data'
  - 'photo'
  - 'picture'
  - 'pfp'
where raw_user_meta_data ?| array[
  'profileImage',
  'profile_image',
  'avatarData',
  'avatar_data',
  'photo',
  'picture',
  'pfp'
];
