import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Actual PostgreSQL RLS/GRANT/trigger execution in memory. No remote credentials.
// Supabase's auth/storage schemas are minimal fixtures, not a running Storage API.
test("feedback migration enforces RLS, column grants, owner-only notes, cooldown and Storage ownership", async () => {
  const db = new PGlite();
  const owner = "11111111-1111-4111-8111-111111111111";
  const member = "22222222-2222-4222-8222-222222222222";
  const other = "33333333-3333-4333-8333-333333333333";
  const report = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
 create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
 grant usage on schema public,auth,storage to authenticated,anon; grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant select,insert,update,delete on storage.objects to authenticated;
 create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;
 insert into auth.users values ('${owner}','owner@example.test'),('${member}','member@example.test'),('${other}','other@example.test');`);
    await db.exec(
      readFileSync(
        new URL(
          "../supabase/migrations/20260916161658_feedback_owner_admin.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      `insert into feedback_private.owner(user_id) values('${owner}');`,
    );
    const asUser = async (uid) => {
      await db.exec(
        `reset role;select set_config('request.jwt.claim.sub','${uid}',false);set role authenticated;`,
      );
    };
    const bugInsert = (user, requestId = report, extra = "") =>
      `insert into public.bug_reports(id,user_id,request_id,title,description,submitter_label${extra}) values ('${report}','${user}','${requestId}','Broken menu','A sufficiently detailed report','forged label')`;
    await asUser(member);
    assert.equal(
      (await db.query("select public.feedback_is_owner() as allowed")).rows[0]
        .allowed,
      false,
    );
    await assert.rejects(
      db.exec(`select * from feedback_private.owner`),
      /permission denied/,
    );
    await assert.rejects(db.exec(bugInsert(other)), /Invalid submitter/);
    await db.exec(bugInsert(member));
    assert.equal(
      (await db.query("select * from public.bug_reports")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select admin_notes from public.bug_reports")).rows
        .length,
      0,
    );
    await db.exec(
      `update public.bug_reports set status='fixed',admin_notes='attacker';`,
    );
    await assert.rejects(
      db.exec(
        `insert into public.feature_suggestions(user_id,request_id,title,description,submitter_label,status) values('${member}',gen_random_uuid(),'Idea title','Enough useful detail','fake','shipped')`,
      ),
      /permission denied/,
    );
    await assert.rejects(
      db.exec(`update public.bug_reports set user_id='${other}'`),
      /permission denied/,
    );
    await assert.rejects(
      db.exec(`delete from public.bug_reports`),
      /permission denied/,
    );
    // Replayed request is a no-op, not a second row or a cooldown failure.
    await db.exec(bugInsert(member));
    await assert.rejects(
      db.exec(
        `insert into public.feature_suggestions(user_id,request_id,title,description,submitter_label) values('${member}',gen_random_uuid(),'Idea title','Enough useful detail','fake')`,
      ),
      /Please wait/,
    );
    const path = `${member}/bugs/${report}/${other}.png`;
    await db.exec(
      `insert into storage.objects(bucket_id,name) values('feedback','${path}')`,
    );
    await assert.rejects(
      db.exec(
        `insert into storage.objects(bucket_id,name) values('feedback','${other}/bugs/${report}/${other}.png')`,
      ),
      /row-level security/,
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await db.exec(
      "reset role; create policy unrelated_wide_read on storage.objects for select to authenticated using (true);",
    );
    await asUser(other);
    assert.equal(
      (await db.query("select * from public.bug_reports")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await db.exec(
      `insert into public.feature_suggestions(user_id,request_id,title,description,benefit,category,submitter_label) values('${other}',gen_random_uuid(),'Better library','A useful feature idea','Easier browsing','Library','forged')`,
    );
    await asUser(owner);
    assert.equal(
      (await db.query("select public.feedback_is_owner() as allowed")).rows[0]
        .allowed,
      true,
    );
    const rows = (await db.query("select * from public.bug_reports")).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "new");
    assert.equal(rows[0].submitter_label, "member@example.test");
    await db.exec(
      `update public.bug_reports set status='fixed',admin_notes='owner only',archived_at=now();update public.feature_suggestions set status='planned',admin_notes='private idea';`,
    );
    assert.equal(
      (await db.query("select admin_notes from public.bug_reports")).rows[0]
        .admin_notes,
      "owner only",
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      1,
    );
    await asUser(member);
    assert.equal(
      (await db.query("select admin_notes from public.bug_reports")).rows
        .length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.feature_suggestions")).rows.length,
      0,
    );
    await db.exec("reset role; set role anon;");
    await assert.rejects(
      db.query("select * from public.bug_reports"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select public.feedback_is_owner()"),
      /permission denied/,
    );
    await db.exec("reset role;delete from feedback_private.owner;");
    await asUser(owner);
    assert.equal(
      (await db.query("select public.feedback_is_owner() as allowed")).rows[0]
        .allowed,
      false,
    );
    assert.equal(
      (await db.query("select * from public.bug_reports")).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});
