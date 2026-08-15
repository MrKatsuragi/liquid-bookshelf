begin;

alter table public.books
  add column if not exists barcode text,
  add column if not exists media_type text,
  add column if not exists series text,
  add column if not exists issue_number text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'books_media_type_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_media_type_check
      check (media_type is null or media_type in ('book', 'comic', 'graphic_novel', 'manga'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'books_barcode_length_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_barcode_length_check
      check (barcode is null or char_length(barcode) <= 64);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'books_series_length_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_series_length_check
      check (series is null or char_length(series) <= 500);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'books_issue_number_length_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_issue_number_length_check
      check (issue_number is null or char_length(issue_number) <= 64);
  end if;
end
$$;

commit;
