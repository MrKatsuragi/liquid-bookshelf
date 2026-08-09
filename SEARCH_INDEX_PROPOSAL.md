# Liquid Bookshelf Search Index Proposal

This is a proposal only. Do not apply it until explicitly approved.

## Goal

Cache public bibliographic metadata that Liquid Bookshelf discovers from approved providers so future searches do not have to rediscover the same editions from external catalogues.

## Proposed Tables

```sql
create table public.search_works (
  id uuid primary key default gen_random_uuid(),
  canonical_title text not null,
  canonical_author text,
  original_language text,
  series_name text,
  normalized_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.search_editions (
  id uuid primary key default gen_random_uuid(),
  work_id uuid references public.search_works(id) on delete set null,
  title text not null,
  author text,
  language text check (language in ('tr', 'en', 'de', 'other')),
  publisher text,
  publication_year text check (publication_year is null or publication_year ~ '^\d{4}$'),
  isbn text,
  series_name text,
  series_volume text,
  normalized_key text not null unique,
  confidence numeric(4, 3) not null default 0.5,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.search_edition_sources (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.search_editions(id) on delete cascade,
  provider text not null,
  provider_record_id text,
  provider_url text,
  raw_language text,
  attribution text,
  last_seen_at timestamptz not null default now(),
  unique (edition_id, provider, provider_record_id)
);

create table public.search_edition_covers (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.search_editions(id) on delete cascade,
  cover_url text not null,
  provider text not null,
  provider_image_id text,
  width integer,
  height integer,
  normalized_url_key text not null,
  last_seen_at timestamptz not null default now(),
  unique (edition_id, normalized_url_key)
);
```

## RLS And Access

The index stores only public bibliographic metadata, not user library data. Recommended RLS:

```sql
alter table public.search_works enable row level security;
alter table public.search_editions enable row level security;
alter table public.search_edition_sources enable row level security;
alter table public.search_edition_covers enable row level security;

create policy "Search metadata is readable by signed-in users"
  on public.search_works for select to authenticated using (true);

create policy "Search editions are readable by signed-in users"
  on public.search_editions for select to authenticated using (true);

create policy "Search edition sources are readable by signed-in users"
  on public.search_edition_sources for select to authenticated using (true);

create policy "Search edition covers are readable by signed-in users"
  on public.search_edition_covers for select to authenticated using (true);
```

Writes should be performed only by server-side code using a service role key that is never exposed to the browser, or by a future controlled RPC with validation.

## Storage And Cost

Only text metadata and cover URLs are cached. Actual cover images are not copied. This should stay small on the Supabase free tier for normal personal use, but the index should have a TTL/cleanup job before broad public traffic.

## Cleanup Strategy

Keep `last_seen_at` on every cache row. A future cleanup task can delete stale low-confidence rows that have not been seen for 90-180 days, while preserving rows selected by users.

## Attribution

Provider attribution should be retained in `search_edition_sources.attribution` and displayed in debug/details where a provider requires it.
