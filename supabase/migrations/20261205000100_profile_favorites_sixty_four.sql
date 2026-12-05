-- Profiles can show up to 64 favourite books (a sideways row with See all). Approved by the owner
-- on 2026-12-05 (redesign). Only the size limit changes; who may see favourites is unchanged.
begin;
alter table public.profiles drop constraint if exists profiles_favorites_limit;
alter table public.profiles add constraint profiles_favorites_limit check (cardinality(favorite_book_ids) <= 64);
commit;
