-- Personal notes on a book. Kept out of public.books so the library sync never carries
-- them: a note is fetched only when its book is opened, a row exists only while the note
-- has text (clearing it deletes the row), and each note is capped at 2,000 characters.
-- Only the owner can read or write; friends' library functions never select this table.
begin;
create table public.book_notes (
 book_id uuid primary key references public.books(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 2000),
 updated_at timestamptz not null default now()
);
create index book_notes_user on public.book_notes(user_id);
alter table public.book_notes enable row level security;
revoke all on public.book_notes from public, anon, authenticated;
grant select, insert, update, delete on public.book_notes to authenticated;
create policy book_notes_read on public.book_notes for select to authenticated using (user_id = (select auth.uid()));
create policy book_notes_insert on public.book_notes for insert to authenticated
 with check (user_id = (select auth.uid()) and exists(select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())));
create policy book_notes_update on public.book_notes for update to authenticated
 using (user_id = (select auth.uid()))
 with check (user_id = (select auth.uid()) and exists(select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())));
create policy book_notes_delete on public.book_notes for delete to authenticated using (user_id = (select auth.uid()));
commit;
