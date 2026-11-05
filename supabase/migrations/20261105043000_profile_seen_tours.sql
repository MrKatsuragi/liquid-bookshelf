-- Menu tours (Select mode, Book Detail, Add Book, Friends, Inbox) the reader has seen,
-- so they show once per account instead of once per browser. Covered by the existing
-- owner-only RLS policies on profiles; the app falls back to the browser copy when this
-- column is missing.
alter table public.profiles
  add column if not exists seen_tours text[] not null default '{}';
