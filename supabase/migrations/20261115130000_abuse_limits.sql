-- Limits that hold even when someone skips the website and writes to the database directly
-- (their own key and session from the browser's developer tools). The forms already stay far
-- below these; they only stop a single account from filling the 500 MB free database.
-- Checked against the live data on 2026-11-15: longest title 124, author 107, username 19,
-- biggest library 423 books, most tags 302.

-- Text sizes.
alter table public.books
  add constraint books_title_length check (char_length(title) <= 1000),
  add constraint books_author_length check (author is null or char_length(author) <= 1000),
  add constraint books_publisher_length check (publisher is null or char_length(publisher) <= 500),
  add constraint books_isbn_length check (isbn is null or char_length(isbn) <= 64),
  add constraint books_cover_url_length check (cover_url is null or char_length(cover_url) <= 2048),
  add constraint books_cover_path_length check (cover_path is null or char_length(cover_path) <= 1024),
  add constraint books_lent_to_length check (lent_to is null or char_length(lent_to) <= 200),
  add constraint books_social_key_length check (social_canonical_key is null or char_length(social_canonical_key) <= 1200);

alter table public.tags add constraint tags_name_length check (char_length(name) <= 200);
alter table public.categories add constraint categories_name_length check (char_length(name) <= 200);

alter table public.profiles
  add constraint profiles_username_length check (username is null or char_length(username) <= 32),
  add constraint profiles_avatar_path_length check (avatar_path is null or char_length(avatar_path) <= 1024),
  add constraint profiles_avatar_id_length check (profile_avatar_id is null or char_length(profile_avatar_id) <= 64),
  add constraint profiles_release_length check (last_seen_release is null or char_length(last_seen_release) <= 32),
  add constraint profiles_seen_tours_limit check (seen_tours is null or cardinality(seen_tours) <= 100);

alter table public.public_book_entities
  add constraint public_book_entities_publisher_length check (publisher is null or char_length(publisher) <= 500),
  add constraint public_book_entities_isbn10_length check (isbn10 is null or char_length(isbn10) <= 16),
  add constraint public_book_entities_language_length check (language is null or char_length(language) <= 16),
  add constraint public_book_entities_identifiers_size check (provider_identifiers is null or octet_length(provider_identifiers::text) <= 4000);

-- Row counts per account. The trigger reads the cap from its argument.
create or replace function social_private.limit_rows_per_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cap integer := tg_argv[0]::integer;
  existing integer;
begin
  execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name) into existing using new.user_id;
  if existing >= cap then
    raise exception 'Limit reached: an account can keep at most % rows in %', cap, tg_table_name using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function social_private.limit_rows_per_user() from public, anon, authenticated;

create trigger books_row_cap before insert on public.books
  for each row execute function social_private.limit_rows_per_user('20000');
create trigger tags_row_cap before insert on public.tags
  for each row execute function social_private.limit_rows_per_user('2000');
create trigger categories_row_cap before insert on public.categories
  for each row execute function social_private.limit_rows_per_user('2000');
