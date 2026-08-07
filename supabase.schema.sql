create type public.book_status as enum ('owned', 'lent', 'borrowed');

create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null default 'Unknown author',
  cover_url text,
  status public.book_status not null default 'owned',
  is_read boolean not null default false,
  lent_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lent_books_need_name check (status <> 'lent' or nullif(btrim(lent_to), '') is not null),
  constraint non_lent_books_have_no_lent_to check (status = 'lent' or lent_to is null)
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index tags_user_lower_name_key on public.tags (user_id, lower(name));
create unique index categories_user_lower_name_key on public.categories (user_id, lower(name));

create table public.book_tags (
  book_id uuid not null references public.books(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (book_id, tag_id)
);

create table public.book_categories (
  book_id uuid not null references public.books(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (book_id, category_id)
);

create index books_user_id_idx on public.books (user_id);
create index book_tags_tag_id_idx on public.book_tags (tag_id);
create index book_categories_category_id_idx on public.book_categories (category_id);

alter table public.books enable row level security;
alter table public.tags enable row level security;
alter table public.categories enable row level security;
alter table public.book_tags enable row level security;
alter table public.book_categories enable row level security;

create policy "Users can read their own books"
  on public.books for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own books"
  on public.books for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own books"
  on public.books for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own books"
  on public.books for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can manage their own tags"
  on public.tags for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can manage their own categories"
  on public.categories for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can manage book tags for their own books"
  on public.book_tags for all to authenticated
  using (
    exists (
      select 1 from public.books
      where books.id = book_tags.book_id
      and books.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.books
      where books.id = book_tags.book_id
      and books.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.tags
      where tags.id = book_tags.tag_id
      and tags.user_id = (select auth.uid())
    )
  );

create policy "Users can manage book categories for their own books"
  on public.book_categories for all to authenticated
  using (
    exists (
      select 1 from public.books
      where books.id = book_categories.book_id
      and books.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.books
      where books.id = book_categories.book_id
      and books.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.categories
      where categories.id = book_categories.category_id
      and categories.user_id = (select auth.uid())
    )
  );

grant usage on schema public to authenticated;
grant usage on type public.book_status to authenticated;
grant select, insert, update, delete on public.books to authenticated;
grant select, insert, update, delete on public.tags to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.book_tags to authenticated;
grant select, insert, update, delete on public.book_categories to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger books_set_updated_at
before update on public.books
for each row
execute function public.set_updated_at();
