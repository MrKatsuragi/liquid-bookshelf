import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

test('a username that only differs by 0/o or 1/l is taken, and sign-in finds its owner either way', async () => {
  const db = new PGlite();
  const owner = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table public.profiles(user_id uuid primary key, username text);`);
    await db.exec(migration('20260814100000_add_case_insensitive_username_uniqueness.sql'));
    await db.exec(migration('20261115120000_username_lookalikes.sql'));
    await db.exec(`insert into public.profiles values ('${owner}', '0xiYGeN');`);

    for (const lookalike of ['OxiYGeN', 'oxiygen', ' 0XIYGEN ']) {
      await assert.rejects(db.exec(`insert into public.profiles values ('${other}', '${lookalike}');`), /duplicate key|unique/, lookalike);
    }
    await db.exec(`insert into public.profiles values ('${other}', 'Oxygen');`); // a different name is still fine

    const resolve = async (name) => (await db.query('select public.resolve_username_user_id($1) as id', [name])).rows[0].id;
    assert.equal(await resolve('0xiYGeN'), owner);
    assert.equal(await resolve('OxiYGeN'), owner);
    assert.equal(await resolve('oxygen'), other);
    assert.equal(await resolve('nobody'), null);
  } finally {
    await db.close();
  }
});

test('1 and l count as the same letter too', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create role service_role; create table public.profiles(user_id uuid primary key, username text);');
    await db.exec(migration('20261115120000_username_lookalikes.sql'));
    await db.exec(`insert into public.profiles values ('11111111-1111-4111-8111-111111111111', 'reader1');`);
    await assert.rejects(db.exec(`insert into public.profiles values ('22222222-2222-4222-8222-222222222222', 'readerl');`), /duplicate key|unique/);
  } finally {
    await db.close();
  }
});
