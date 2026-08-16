create type public.book_status as enum ('owned', 'lent', 'borrowed');

create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null default 'Unknown author',
  cover_url text,
  cover_path text,
  language text,
  publisher text,
  publication_year text,
  isbn text,
  barcode text,
  media_type text,
  series text,
  issue_number text,
  status public.book_status not null default 'owned',
  is_read boolean not null default false,
  lent_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint books_cover_path_not_data_check check (cover_path is null or cover_path !~* '^(data:image/|blob:)'),
  constraint books_language_known_check check (language is null or language in ('tr', 'en', 'de', 'other')),
  constraint books_publication_year_format_check check (publication_year is null or publication_year ~ '^\d{4}$'),
  constraint books_media_type_check check (media_type is null or media_type in ('book', 'comic', 'graphic_novel', 'manga')),
  constraint books_barcode_length_check check (barcode is null or char_length(barcode) <= 64),
  constraint books_series_length_check check (series is null or char_length(series) <= 500),
  constraint books_issue_number_length_check check (issue_number is null or char_length(issue_number) <= 64),
  constraint lent_books_need_name check (status <> 'lent' or nullif(btrim(lent_to), '') is not null),
  constraint non_lent_books_have_no_lent_to check (status = 'lent' or lent_to is null)
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index tags_user_lower_name_key on public.tags (user_id, lower(name));
create unique index categories_user_lower_name_key on public.categories (user_id, lower(name));

create table public.book_tags (
  book_id uuid not null references public.books(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (book_id, tag_id)
);

create table public.book_categories (
  book_id uuid not null references public.books(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (book_id, category_id)
);

create index books_user_id_idx on public.books (user_id);
create index book_tags_tag_id_idx on public.book_tags (tag_id);
create index book_categories_category_id_idx on public.book_categories (category_id);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  avatar_path text,
  profile_avatar_id text,
  app_language text not null default 'en',
  country_code text,
  country_initialized_at timestamptz,
  language_initialized_at timestamptz,
  onboarding_completed_at timestamptz,
  last_seen_release text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_app_language_check check (app_language in ('en', 'tr', 'de')),
  constraint profiles_country_code_check check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  constraint profiles_avatar_path_not_data check (avatar_path is null or avatar_path !~* '^(data:image/|blob:)')
);

create table public.book_metadata_cache (
  id uuid primary key default gen_random_uuid(),
  cache_key text not null unique,
  lookup_type text not null,
  query_normalized text,
  isbn10 text,
  isbn13 text,
  normalized_data jsonb not null default '[]'::jsonb,
  source_data jsonb not null default '{}'::jsonb,
  sources text[] not null default '{}'::text[],
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint book_metadata_cache_lookup_type_check check (lookup_type in ('query', 'isbn')),
  constraint book_metadata_cache_normalized_data_check check (jsonb_typeof(normalized_data) = 'array'),
  constraint book_metadata_cache_source_data_check check (jsonb_typeof(source_data) = 'object')
);

create index book_metadata_cache_isbn13_idx on public.book_metadata_cache (isbn13) where isbn13 is not null;
create index book_metadata_cache_isbn10_idx on public.book_metadata_cache (isbn10) where isbn10 is not null;
create index book_metadata_cache_query_idx on public.book_metadata_cache (query_normalized) where query_normalized is not null;
create index book_metadata_cache_expires_at_idx on public.book_metadata_cache (expires_at);

create index profiles_profile_avatar_id_idx on public.profiles (profile_avatar_id);
create unique index profiles_username_ci_key
  on public.profiles (lower(btrim(username)))
  where username is not null and btrim(username) <> '';

alter table public.books enable row level security;
alter table public.tags enable row level security;
alter table public.categories enable row level security;
alter table public.book_tags enable row level security;
alter table public.book_categories enable row level security;
alter table public.profiles enable row level security;
alter table public.book_metadata_cache enable row level security;

create policy "Users can read their own books"
  on public.books for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own books"
  on public.books for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own books"
  on public.books for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own books"
  on public.books for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can manage their own tags"
  on public.tags for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can manage their own categories"
  on public.categories for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can manage book tags for their own books"
  on public.book_tags for all to authenticated
  using (
    exists (
      select 1 from public.books
      where books.id = book_tags.book_id
      and books.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.books
      where books.id = book_tags.book_id
      and books.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.tags
      where tags.id = book_tags.tag_id
      and tags.user_id = (select auth.uid())
    )
  );

create policy "Users can manage book categories for their own books"
  on public.book_categories for all to authenticated
  using (
    exists (
      select 1 from public.books
      where books.id = book_categories.book_id
      and books.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.books
      where books.id = book_categories.book_id
      and books.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.categories
      where categories.id = book_categories.category_id
      and categories.user_id = (select auth.uid())
    )
  );

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant usage on schema public to authenticated;
grant usage on type public.book_status to authenticated;
grant select, insert, update, delete on public.books to authenticated;
grant select, insert, update, delete on public.tags to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.book_tags to authenticated;
grant select, insert, update, delete on public.book_categories to authenticated;
grant select, insert, update on public.profiles to authenticated;
revoke all on table public.book_metadata_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.book_metadata_cache to service_role;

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

create trigger books_set_updated_at
before update on public.books
for each row
execute function public.set_updated_at();

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create trigger book_metadata_cache_set_updated_at
before update on public.book_metadata_cache
for each row
execute function public.set_updated_at();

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

create policy "Users can read their own avatar files"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can upload their own avatar files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can update their own avatar files"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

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
