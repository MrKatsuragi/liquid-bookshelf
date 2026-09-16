-- PREVIEW/LOCAL ONLY. Configure feedback_private.owner separately; no owner is seeded.
begin;
create schema feedback_private;
revoke all on schema feedback_private from public, anon, authenticated;
grant usage on schema feedback_private to authenticated;

create table feedback_private.owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
alter table feedback_private.owner enable row level security;
revoke all on feedback_private.owner from public, anon, authenticated;

-- Private lookup is the only privilege escalation used by the authorization guard.
-- It has no user-supplied identity argument and reveals only a boolean.
create function feedback_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from feedback_private.owner where user_id = auth.uid()
  );
$$;
revoke all on function feedback_private.is_owner() from public, anon;
grant execute on function feedback_private.is_owner() to authenticated;

create function public.feedback_is_owner() returns boolean
language sql stable security invoker set search_path='' as $$
  select feedback_private.is_owner();
$$;
revoke all on function public.feedback_is_owner() from public, anon;
grant execute on function public.feedback_is_owner() to authenticated;

create table public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text not null check (char_length(btrim(description)) between 10 and 6000),
  expected_behavior text check (char_length(expected_behavior) <= 3000),
  reproduction_steps text check (char_length(reproduction_steps) <= 3000),
  status text not null default 'new' check (status in ('new','investigating','fixing','need_info','fixed','duplicate','wont_fix')),
  app_version text check (char_length(app_version) <= 40),
  page_path text check (page_path is null or (page_path ~ '^/[^?#]*$' and char_length(page_path) <= 300)),
  device_info text check (char_length(device_info) <= 100),
  browser_info text check (char_length(browser_info) <= 100),
  screenshot_path text check (screenshot_path is null or screenshot_path ~ ('^' || user_id::text || '/bugs/' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$')),
  submitter_label text not null check (char_length(submitter_label) between 1 and 254),
  admin_notes text not null default '' check (char_length(admin_notes) <= 6000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, request_id)
);
create table public.feature_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text not null check (char_length(btrim(description)) between 10 and 6000),
  benefit text check (char_length(benefit) <= 3000),
  category text check (category is null or category in ('Library','Search','Social','Design','Account','Other')),
  status text not null default 'new' check (status in ('new','considering','planned','building','shipped','maybe_later','not_planned')),
  submitter_label text not null check (char_length(submitter_label) between 1 and 254),
  admin_notes text not null default '' check (char_length(admin_notes) <= 6000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, request_id)
);
create index bug_reports_created on public.bug_reports(created_at desc);
create index bug_reports_user_created on public.bug_reports(user_id, created_at desc);
create index feature_suggestions_created on public.feature_suggestions(created_at desc);
create index feature_suggestions_user_created on public.feature_suggestions(user_id, created_at desc);
alter table public.bug_reports enable row level security;
alter table public.feature_suggestions enable row level security;
revoke all on public.bug_reports, public.feature_suggestions from public, anon, authenticated;
-- INSERT grants deliberately exclude status, notes, timestamps and archive state.
grant insert (id,user_id,request_id,title,description,expected_behavior,reproduction_steps,app_version,page_path,device_info,browser_info,screenshot_path,submitter_label) on public.bug_reports to authenticated;
grant insert (id,user_id,request_id,title,description,benefit,category,submitter_label) on public.feature_suggestions to authenticated;
grant select on public.bug_reports, public.feature_suggestions to authenticated;
grant update (status,admin_notes,archived_at) on public.bug_reports, public.feature_suggestions to authenticated;
create policy bugs_submit_self on public.bug_reports for insert to authenticated with check ((select auth.uid()) = user_id and not coalesce((select auth.jwt()->>'is_anonymous')::boolean,false));
create policy ideas_submit_self on public.feature_suggestions for insert to authenticated with check ((select auth.uid()) = user_id and not coalesce((select auth.jwt()->>'is_anonymous')::boolean,false));
create policy bugs_owner_read on public.bug_reports for select to authenticated using ((select feedback_private.is_owner()));
create policy ideas_owner_read on public.feature_suggestions for select to authenticated using ((select feedback_private.is_owner()));
create policy bugs_owner_update on public.bug_reports for update to authenticated using ((select feedback_private.is_owner())) with check ((select feedback_private.is_owner()));
create policy ideas_owner_update on public.feature_suggestions for update to authenticated using ((select feedback_private.is_owner())) with check ((select feedback_private.is_owner()));

-- Trigger reads private feedback solely to enforce identity, idempotency and a
-- cross-table cooldown. It never returns rows and is not an exposed RPC.
create function feedback_private.before_submit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare latest timestamptz; total integer; duplicate_request boolean;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'Invalid submitter' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 723));
  if tg_table_name = 'bug_reports' then
    select exists(select 1 from public.bug_reports where user_id=auth.uid() and request_id=new.request_id) into duplicate_request;
  else
    select exists(select 1 from public.feature_suggestions where user_id=auth.uid() and request_id=new.request_id) into duplicate_request;
  end if;
  if duplicate_request then return null; end if;
  select max(created_at), count(*) into latest,total from (
    select created_at from public.bug_reports where user_id=auth.uid() and created_at > now()-interval '1 hour'
    union all
    select created_at from public.feature_suggestions where user_id=auth.uid() and created_at > now()-interval '1 hour'
  ) recent;
  if latest > now()-interval '10 seconds' or total >= 20 then
    raise exception 'Please wait before submitting again' using errcode='P0001';
  end if;
  -- Never accept a client-supplied identity label, even through the Data API.
  select coalesce(nullif(email,''),'Library member') into new.submitter_label from auth.users where id=auth.uid();
  new.created_at=now(); new.updated_at=now();
  return new;
end;
$$;
revoke all on function feedback_private.before_submit() from public, anon, authenticated;
create trigger bug_submit_guard before insert on public.bug_reports for each row execute function feedback_private.before_submit();
create trigger idea_submit_guard before insert on public.feature_suggestions for each row execute function feedback_private.before_submit();
create function feedback_private.touch_updated() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on function feedback_private.touch_updated() from public, anon, authenticated;
create trigger bug_updated before update on public.bug_reports for each row execute function feedback_private.touch_updated();
create trigger idea_updated before update on public.feature_suggestions for each row execute function feedback_private.touch_updated();

-- A fresh dedicated private bucket: no existing bucket's settings are changed.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('feedback','feedback',false,3145728,array['image/jpeg','image/png','image/webp']);
create policy feedback_upload_self on storage.objects for insert to authenticated
with check (bucket_id='feedback' and (storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/bugs/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
create policy feedback_owner_read on storage.objects for select to authenticated
using (bucket_id='feedback' and (select feedback_private.is_owner()));
-- Restrictive guards keep unrelated permissive Storage policies from opening this bucket.
create policy feedback_read_boundary on storage.objects as restrictive for select to authenticated
using (bucket_id <> 'feedback' or (select feedback_private.is_owner()));
create policy feedback_anon_boundary on storage.objects as restrictive for all to anon
using (bucket_id <> 'feedback') with check (bucket_id <> 'feedback');
create policy feedback_insert_boundary on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'feedback' or ((storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/bugs/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'));
create policy feedback_update_boundary on storage.objects as restrictive for update to public
using (bucket_id <> 'feedback') with check (bucket_id <> 'feedback');
create policy feedback_delete_boundary on storage.objects as restrictive for delete to public
using (bucket_id <> 'feedback');
-- No public/normal-user SELECT, UPDATE or DELETE and no public URL is saved.
-- No destructive feedback delete is exposed; archive is an owner-only update.
commit;
