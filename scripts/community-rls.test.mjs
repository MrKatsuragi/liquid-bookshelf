import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
test('community migration enforces ownership, half stars, unique votes, cooldown and safe profiles in PostgreSQL', async () => {
 const db = new PGlite();
 const alice='11111111-1111-4111-8111-111111111111', bob='22222222-2222-4222-8222-222222222222', book='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 try {
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth,public to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
   create table public.profiles(user_id uuid primary key,username text,profile_avatar_id text,email text,private_notes text);
   alter table public.profiles enable row level security;grant select on public.profiles to authenticated;
   create policy private_profiles on public.profiles to authenticated using(user_id=auth.uid());
   insert into auth.users values('${alice}'),('${bob}');insert into profiles values('${alice}','Alice','male-1','secret@example.test','private'),('${bob}','Bob','male-2','other@example.test','private');`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20260917213952_public_book_community.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261102120000_community_rating_delete.sql',import.meta.url),'utf8'));
  await db.exec(`insert into public_book_entities(id,canonical_key,title,author) values('${book}','isbn13:9780140328721','Matilda','Roald Dahl');`);
  const user=async uid=>db.exec(`reset role;select set_config('request.jwt.claim.sub','${uid}',false);set role authenticated;`);
  const cooldown=async()=>db.exec('reset role;delete from community_private.cooldowns;');
  await user(alice);
  await assert.rejects(db.exec(`insert into public_book_ratings(public_book_id,user_id,rating) values('${book}','${bob}',4)`),/Invalid user|row-level/);
  for(const rating of [0,5.5,.75,.51]) await assert.rejects(db.exec(`insert into public_book_ratings(public_book_id,rating) values('${book}',${rating})`),/check constraint/);
  await db.exec(`insert into public_book_ratings(public_book_id,rating) values('${book}',.5);`);
  await assert.rejects(db.exec(`update public_book_ratings set rating=1`),/wait/);
  for(let rating=1;rating<=5;rating+=.5){await cooldown();await user(alice);await db.exec(`update public_book_ratings set rating=${rating}`);}
  await cooldown();await user(alice);
  await assert.rejects(db.exec(`insert into public_book_ratings(public_book_id,rating) values('${book}',3)`),/unique constraint/);
  await db.exec(`insert into public_book_comments(public_book_id,body) values('${book}','A public comment')`);
  await assert.rejects(db.exec(`insert into public_book_comments(public_book_id,body) values('${book}','Again')`),/wait/);
  await cooldown();await user(alice);
  await assert.rejects(db.exec(`insert into public_book_comments(public_book_id,body) values('${book}',repeat('x',1001))`),/check constraint/);
  await user(bob);
  assert.equal((await db.query('select * from public_book_comments')).rows.length,1);
  await db.exec(`update public_book_comments set body='attacker';delete from public_book_comments;update public_book_ratings set rating=1;delete from public_book_ratings;`);
  // Bob's delete statements matched no rows: Alice's comment and rating are untouched.
  await user(alice);
  assert.equal((await db.query('select * from public_book_comments')).rows.length,1);
  assert.equal((await db.query('select * from public_book_ratings')).rows.length,1);
  await user(bob);
  await assert.rejects(db.exec(`insert into public_book_comments(public_book_id,user_id,body) values('${book}','${alice}','spoofed')`),/Invalid user|row-level/);
  await db.exec(`insert into public_book_ratings(public_book_id,rating) values('${book}',3);`);
  assert.deepEqual((await db.query(`select * from community_rating_summary('${book}')`)).rows[0],{average:'4.0000000000000000',count:2});
  const projected=(await db.query(`select * from community_profiles(array['${alice}'::uuid])`)).rows[0];
  assert.deepEqual(Object.keys(projected).sort(),['profile_avatar_id','user_id','username']);assert.equal(projected.username,'Alice');
  assert.equal((await db.query(`select * from profiles where user_id='${alice}'`)).rows.length,0);
  await assert.rejects(db.exec('select * from community_private.cooldowns'),/permission denied/);
  await assert.rejects(db.exec(`update public_book_comments set user_id='${bob}'`),/permission denied/);
  await user(alice);assert.equal((await db.query('select body from public_book_comments')).rows[0].body,'A public comment');
  await cooldown();await user(alice);await db.exec(`update public_book_comments set body='Edited by owner'`);await db.exec('delete from public_book_comments');
  // Ratings: only the owner can delete (no cooldown on delete); the other reader's rating survives.
  await db.exec('delete from public_book_ratings');
  await db.exec('reset role;');
  assert.deepEqual((await db.query('select user_id from public_book_ratings')).rows,[{user_id:bob}]);
  await cooldown();await user(bob);await db.exec(`insert into public_book_comments(public_book_id,body) values('${book}','Bob stays')`);
  await user(alice);await db.exec('delete from public_book_comments');
  await db.exec('reset role;');assert.equal((await db.query('select * from public_book_comments')).rows.length,1);
  await user(bob);await db.exec('delete from public_book_ratings');
  await db.exec('reset role;');assert.equal((await db.query('select * from public_book_ratings')).rows.length,0);
  await cooldown();await user(alice);await db.exec(`insert into public_book_ratings(public_book_id,rating) values('${book}',2)`);
  await db.exec('set role anon;');
  await assert.rejects(db.exec('delete from public_book_ratings'),/permission denied/);
  await assert.rejects(db.exec('delete from public_book_comments'),/permission denied/);
  await db.exec('reset role;');assert.equal((await db.query('select * from public_book_ratings')).rows.length,1);
  await db.exec('reset role;set role anon;');await assert.rejects(db.exec('select * from public_book_comments'),/permission denied/);
 }finally{await db.close();}
});
