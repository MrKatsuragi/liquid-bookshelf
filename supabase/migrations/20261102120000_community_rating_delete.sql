-- PREVIEW REVIEW ONLY. Apply only after separate database approval.
begin;
-- Let a reader clear their own public rating (the original migration only granted insert/update).
grant delete on public.public_book_ratings to authenticated;
create policy ratings_delete on public.public_book_ratings for delete to authenticated using (user_id = (select auth.uid()));
commit;
