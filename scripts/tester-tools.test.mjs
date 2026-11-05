import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SEED_BOOKS, TEST_FRIENDS, bookKey, clampCount, pickSampleBooks, shareItem, testFriendIdentity } from '../lib/tester/sample.js';

test('the sample library has 300 distinct books with covers in three languages and comics', () => {
  assert.equal(SEED_BOOKS.length, 300);
  assert.equal(new Set(SEED_BOOKS.map(bookKey)).size, 300);
  assert.ok(SEED_BOOKS.every((book) => book.cover_url.startsWith('https://covers.openlibrary.org/')));
  for (const language of ['en', 'tr', 'de']) assert.ok(SEED_BOOKS.filter((book) => book.language === language).length >= 30, language);
  for (const media of ['manga', 'comic']) assert.ok(SEED_BOOKS.some((book) => book.media_type === media), media);
  assert.ok(SEED_BOOKS.every((book) => !book.publication_year || /^\d{4}$/.test(book.publication_year)));
});

test('picked books skip ones already in the library and satisfy the books table checks', () => {
  const existing = SEED_BOOKS.slice(0, 290).map(bookKey);
  const rows = pickSampleBooks({ userId: 'u1', existingKeys: existing, count: 25 });
  assert.equal(rows.length, 25);
  assert.equal(new Set(rows.map(bookKey)).size, 25);
  assert.equal(rows.filter((row) => !row.title.includes('(copy ')).length, 10, 'the 10 missing sample books come first');
  for (const row of rows) {
    assert.equal(row.user_id, 'u1');
    assert.ok(['owned', 'lent', 'borrowed'].includes(row.status));
    assert.equal(row.status === 'lent', Boolean(row.lent_to), 'lent books name a reader, others have none');
  }
});

test('test friends have valid, tester-specific usernames on a reserved domain', () => {
  const identity = testFriendIdentity('3a9c1f22-0000-4000-8000-000000000000', 2);
  assert.equal(identity.username, 'deniz_test_3a9c1f22');
  assert.ok(identity.username.length <= 32 && /^[a-z0-9_.-]+$/.test(identity.username));
  assert.match(identity.email, /@example\.com$/);
  assert.equal(TEST_FRIENDS.length, 3);
  assert.throws(() => testFriendIdentity('x', 9));
});

test('shared items copy the same fields as the database send function', () => {
  const item = shareItem({ id: 'b1', title: 'T', author: 'A', isbn: null, publisher: null, language: 'en', publication_year: '2001', media_type: 'book', series: null, issue_number: null }, 1);
  assert.equal(item.position, 1);
  assert.deepEqual(Object.keys(item.book), ['sourceBookId', 'title', 'author', 'isbn', 'publisher', 'language', 'publication_year', 'media_type', 'series', 'issue_number']);
  assert.equal(clampCount('500', 300), 300);
  assert.equal(clampCount('abc', 300), 0);
});

test('tester tools never run for test friends or other accounts (the owner gets safe mode)', async () => {
  const source = await readFile(new URL('../lib/server/tester.js', import.meta.url), 'utf8');
  assert.match(source, /app_metadata\?\.tester === true && !user\.app_metadata\?\.test_friend_of && user\.id !== adminId/);
  assert.match(source, /if \(request\.method !== 'GET' && !sameCommunityOrigin\(request\)\)/);
  assert.match(source, /owner\?\.app_metadata\?\.test_friend_of !== userId/, 'a username someone else owns is never used as a test friend');
  assert.match(source, /delete\(\)\.eq\('user_id', userId\)\.in\('id'/, 'deletes are limited to the tester\'s own books');
  const app = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("onOpenTesterTools={session?.user?.app_metadata?.tester === true || isFeedbackAdmin ?"));
});
