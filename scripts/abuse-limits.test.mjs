import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const owner = '11111111-1111-4111-8111-111111111111';

// The tables with only the columns the migration touches.
async function database() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema social_private;
    create table public.books(id serial primary key, user_id uuid, title text not null, author text, publisher text, isbn text,
      cover_url text, cover_path text, lent_to text, social_canonical_key text);
    create table public.tags(id serial primary key, user_id uuid, name text not null);
    create table public.categories(id serial primary key, user_id uuid, name text not null);
    create table public.profiles(user_id uuid primary key, username text, avatar_path text, profile_avatar_id text, last_seen_release text, seen_tours text[]);
    create table public.public_book_entities(id serial primary key, publisher text, isbn10 text, language text, provider_identifiers jsonb);`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261115130000_abuse_limits.sql', import.meta.url), 'utf8'));
  return db;
}

test('oversized text written straight to the database is refused; normal books are fine', async () => {
  const db = await database();
  try {
    await db.exec(`insert into public.books(user_id, title, author) values ('${owner}', 'Bir Ömür Nasıl Yaşanır?', 'İlber Ortaylı');`);
    await assert.rejects(db.exec(`insert into public.books(user_id, title) values ('${owner}', repeat('x', 1001));`), /books_title_length/);
    await assert.rejects(db.exec(`insert into public.tags(user_id, name) values ('${owner}', repeat('x', 201));`), /tags_name_length/);
    await assert.rejects(db.exec(`insert into public.profiles(user_id, username) values ('${owner}', repeat('x', 33));`), /profiles_username_length/);
  } finally {
    await db.close();
  }
});

test('an account cannot add rows past its cap', async () => {
  const db = await database();
  try {
    // Same trigger function as the migration, with a cap of 3 so the test stays fast.
    await db.exec(`drop trigger books_row_cap on public.books;
      create trigger books_row_cap before insert on public.books for each row execute function social_private.limit_rows_per_user('3');
      insert into public.books(user_id, title) select '${owner}', 'Book ' || n from generate_series(1, 3) n;`);
    await assert.rejects(db.exec(`insert into public.books(user_id, title) values ('${owner}', 'One too many');`), /Limit reached/);
    // Another account is counted on its own.
    await db.exec(`insert into public.books(user_id, title) values ('22222222-2222-4222-8222-222222222222', 'Fine');`);
  } finally {
    await db.close();
  }
});
