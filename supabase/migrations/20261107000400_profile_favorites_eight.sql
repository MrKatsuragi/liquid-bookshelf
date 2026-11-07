-- Profiles show up to eight favourite books (one row of eight on computers, two rows of four on
-- phones). Only the size limit changes; who may see favourites is unchanged.
begin;
alter table public.profiles drop constraint if exists profiles_favorites_limit;
alter table public.profiles add constraint profiles_favorites_limit check (cardinality(favorite_book_ids) <= 8);
commit;
