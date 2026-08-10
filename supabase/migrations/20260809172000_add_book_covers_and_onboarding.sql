alter table public.books
  add column if not exists cover_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'books_cover_path_not_data_check'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_cover_path_not_data_check
      check (cover_path is null or cover_path !~* '^(data:image/|blob:)');
  end if;
end;
$$;

alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_skipped_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-covers',
  'book-covers',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can read their own book covers'
  ) then
    create policy "Users can read their own book covers"
      on storage.objects for select
      to authenticated
      using (
        bucket_id = 'book-covers'
        and (select auth.uid())::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can upload their own book covers'
  ) then
    create policy "Users can upload their own book covers"
      on storage.objects for insert
      to authenticated
      with check (
        bucket_id = 'book-covers'
        and (select auth.uid())::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can update their own book covers'
  ) then
    create policy "Users can update their own book covers"
      on storage.objects for update
      to authenticated
      using (
        bucket_id = 'book-covers'
        and (select auth.uid())::text = (storage.foldername(name))[1]
      )
      with check (
        bucket_id = 'book-covers'
        and (select auth.uid())::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can delete their own book covers'
  ) then
    create policy "Users can delete their own book covers"
      on storage.objects for delete
      to authenticated
      using (
        bucket_id = 'book-covers'
        and (select auth.uid())::text = (storage.foldername(name))[1]
      );
  end if;
end;
$$;
