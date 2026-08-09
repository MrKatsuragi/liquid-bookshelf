alter table public.books
  add column if not exists language text,
  add column if not exists publisher text,
  add column if not exists publication_year text,
  add column if not exists isbn text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'books_language_known_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_language_known_check
      check (language is null or language in ('tr', 'en', 'de', 'other'));
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'books_publication_year_format_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_publication_year_format_check
      check (publication_year is null or publication_year ~ '^\d{4}$');
  end if;
end;
$$;

alter table public.profiles
  add column if not exists app_language text not null default 'en';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_app_language_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_app_language_check
      check (app_language in ('en', 'tr', 'de'));
  end if;
end;
$$;
