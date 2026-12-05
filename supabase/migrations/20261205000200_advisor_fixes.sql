-- Database advisor fixes (approved by the owner on 2026-12-05): index the two foreign keys the
-- performance advisor flags, and write the two feedback insert policies so auth.jwt() is evaluated
-- once per statement. The rules themselves are unchanged.
begin;
create index if not exists accepted_items_recipient_user_id_idx on social_private.accepted_items(recipient_user_id);
create index if not exists share_sends_share_id_idx on social_private.share_sends(share_id);
alter policy bugs_submit_self on public.bug_reports
  with check ((select auth.uid()) = user_id and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
alter policy ideas_submit_self on public.feature_suggestions
  with check ((select auth.uid()) = user_id and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
commit;
