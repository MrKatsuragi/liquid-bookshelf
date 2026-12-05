-- Book comments: a spoiler flag (the text stays blurred until tapped) and "helpful" marks.
-- Approved by the owner on 2026-12-05 (redesign). Who may read or write comments is unchanged.
begin;
alter table public.public_book_comments add column spoiler boolean not null default false;
grant insert(spoiler), update(spoiler) on public.public_book_comments to authenticated;

-- One helpful mark per reader per comment; readers can mark and unmark only as themselves.
create table public.public_book_comment_likes (
 comment_id uuid not null references public.public_book_comments(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(comment_id, user_id)
);
create index public_book_comment_likes_user on public.public_book_comment_likes(user_id);
alter table public.public_book_comment_likes enable row level security;
revoke all on public.public_book_comment_likes from public, anon, authenticated;
grant select, delete on public.public_book_comment_likes to authenticated;
grant insert(comment_id, user_id) on public.public_book_comment_likes to authenticated;
create policy comment_likes_read on public.public_book_comment_likes for select to authenticated using ((select auth.uid()) is not null);
create policy comment_likes_insert on public.public_book_comment_likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy comment_likes_delete on public.public_book_comment_likes for delete to authenticated using (user_id = (select auth.uid()));

-- Counts for one page of comments (at most 31 ids) without sending every like row to the server.
create function public.community_comment_likes(comment_ids uuid[])
returns table(comment_id uuid, likes bigint, mine boolean)
language sql stable security invoker set search_path = ''
as $$
  select l.comment_id, count(*)::bigint, bool_or(l.user_id = (select auth.uid()))
  from public.public_book_comment_likes l
  where l.comment_id = any(comment_ids[1:31])
  group by l.comment_id
$$;
revoke all on function public.community_comment_likes(uuid[]) from public, anon;
grant execute on function public.community_comment_likes(uuid[]) to authenticated;
commit;
