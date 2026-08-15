create table if not exists public.book_metadata_cache (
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

create index if not exists book_metadata_cache_isbn13_idx
  on public.book_metadata_cache (isbn13)
  where isbn13 is not null;

create index if not exists book_metadata_cache_isbn10_idx
  on public.book_metadata_cache (isbn10)
  where isbn10 is not null;

create index if not exists book_metadata_cache_query_idx
  on public.book_metadata_cache (query_normalized)
  where query_normalized is not null;

create index if not exists book_metadata_cache_expires_at_idx
  on public.book_metadata_cache (expires_at);

alter table public.book_metadata_cache enable row level security;

revoke all on table public.book_metadata_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.book_metadata_cache to service_role;

drop trigger if exists book_metadata_cache_set_updated_at on public.book_metadata_cache;
create trigger book_metadata_cache_set_updated_at
before update on public.book_metadata_cache
for each row
execute function public.set_updated_at();
