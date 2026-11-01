-- PREVIEW REVIEW ONLY. Apply only after separate database approval.
begin;
create schema if not exists community_private;
revoke all on schema community_private from public, anon, authenticated;
create table public.public_book_entities (
 id uuid primary key default gen_random_uuid(), canonical_key text not null unique check (length(canonical_key) between 10 and 1200 and canonical_key ~ '^(isbn13:|provider:|metadata:)'),
 isbn13 text, isbn10 text, title text not null check(length(title) between 1 and 300), author text not null check(length(author) between 1 and 300),
 publisher text, language text, provider_identifiers jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table public.public_book_ratings (
 id uuid primary key default gen_random_uuid(), public_book_id uuid not null references public.public_book_entities(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 rating numeric not null check(rating >= 0.5 and rating <= 5 and rating * 2 = trunc(rating * 2)),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(public_book_id,user_id)
);
create table public.public_book_comments (
 id uuid primary key default gen_random_uuid(), public_book_id uuid not null references public.public_book_entities(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1000), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index public_book_comments_page on public.public_book_comments(public_book_id,created_at desc,id desc);
create index public_book_comments_user on public.public_book_comments(user_id);
create index public_book_ratings_user on public.public_book_ratings(user_id);
alter table public.public_book_entities enable row level security;
alter table public.public_book_ratings enable row level security;
alter table public.public_book_comments enable row level security;
revoke all on public.public_book_entities,public.public_book_ratings,public.public_book_comments from public,anon,authenticated;
grant select on public.public_book_entities,public.public_book_ratings,public.public_book_comments to authenticated;
grant insert(canonical_key,isbn13,isbn10,title,author,publisher,language,provider_identifiers) on public.public_book_entities to authenticated;
grant insert(public_book_id,user_id,rating),update(rating) on public.public_book_ratings to authenticated;
grant insert(public_book_id,user_id,body),update(body),delete on public.public_book_comments to authenticated;
create policy entities_read on public.public_book_entities for select to authenticated using ((select auth.uid()) is not null);
create policy entities_insert on public.public_book_entities for insert to authenticated with check ((select auth.uid()) is not null);
create policy ratings_read on public.public_book_ratings for select to authenticated using ((select auth.uid()) is not null);
create policy ratings_insert on public.public_book_ratings for insert to authenticated with check (user_id=(select auth.uid()));
create policy ratings_update on public.public_book_ratings for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy comments_read on public.public_book_comments for select to authenticated using ((select auth.uid()) is not null);
create policy comments_insert on public.public_book_comments for insert to authenticated with check (user_id=(select auth.uid()));
create policy comments_update on public.public_book_comments for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy comments_delete on public.public_book_comments for delete to authenticated using (user_id=(select auth.uid()));
create table community_private.cooldowns(user_id uuid not null references auth.users(id) on delete cascade,kind text not null,last_at timestamptz not null,primary key(user_id,kind));
-- Trigger-only definer: private cooldown state is never client-readable/writable.
create function community_private.check_write() returns trigger language plpgsql security definer set search_path='' as $$
declare accepted uuid; delay_seconds integer;
begin
 if auth.uid() is null or new.user_id <> auth.uid() then raise exception 'Invalid user' using errcode='42501'; end if;
 if tg_op='UPDATE' then
  if new.user_id <> old.user_id or new.public_book_id <> old.public_book_id or new.id <> old.id then raise exception 'Identity is immutable' using errcode='42501'; end if;
  new.created_at := old.created_at;
 else new.created_at := now(); end if;
 new.updated_at := now();
 delay_seconds := case when tg_table_name='public_book_comments' then 5 else 1 end;
 insert into community_private.cooldowns(user_id,kind,last_at) values(auth.uid(),tg_table_name,now())
 on conflict(user_id,kind) do update set last_at=excluded.last_at
 where community_private.cooldowns.last_at <= now()-make_interval(secs=>delay_seconds)
 returning user_id into accepted;
 if accepted is null then raise exception 'Please wait before posting again' using errcode='P0001'; end if;
 return new;
end $$;
revoke all on function community_private.check_write() from public,anon,authenticated;
create trigger ratings_guard before insert or update on public.public_book_ratings for each row execute function community_private.check_write();
create trigger comments_guard before insert or update on public.public_book_comments for each row execute function community_private.check_write();
-- Authenticated, narrow projection for comment identities; never emails/paths/auth metadata.
-- Definer is needed because the private profiles RLS only exposes one's own profile.
create function community_private.profiles(user_ids uuid[]) returns table(user_id uuid,username text,profile_avatar_id text)
language sql stable security definer set search_path='' as $$
 select p.user_id,p.username,p.profile_avatar_id from public.profiles p
 where auth.uid() is not null and p.user_id=any(user_ids) and cardinality(user_ids)<=50
 and exists(select 1 from public.public_book_comments c where c.user_id=p.user_id)
$$;
revoke all on function community_private.profiles(uuid[]) from public,anon,authenticated;
grant usage on schema community_private to authenticated;
grant execute on function community_private.profiles(uuid[]) to authenticated;
create function public.community_profiles(user_ids uuid[]) returns table(user_id uuid,username text,profile_avatar_id text)
language sql stable security invoker set search_path='' as $$select * from community_private.profiles(user_ids)$$;
revoke all on function public.community_profiles(uuid[]) from public,anon,authenticated;
grant execute on function public.community_profiles(uuid[]) to authenticated;
-- Aggregate inside Postgres, so rating count doesn't require downloading all votes.
create function public.community_rating_summary(book_id uuid) returns table(average numeric,count bigint)
language sql stable security invoker set search_path='' as $$
 select avg(rating),count(*) from public.public_book_ratings where public_book_id=book_id
$$;
revoke all on function public.community_rating_summary(uuid) from public,anon,authenticated;
grant execute on function public.community_rating_summary(uuid) to authenticated;
commit;
