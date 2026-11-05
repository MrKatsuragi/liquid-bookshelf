import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eligibleDailyBooks, localDateKey, previousLocalDateKey, selectDailyBook } from '../lib/daily-book.js';
import { createSignedUrlCache } from '../lib/ui/signed-url-cache.js';

const books = [
  { id: 'c', title: 'Charlie', author: 'C. Author', cover_display_url: 'signed-c' },
  { id: 'a', title: 'Alpha', author: 'A. Author', cover_display_url: 'signed-a' },
  { id: 'b', title: 'Bravo', author: 'B. Author', cover_display_url: 'signed-b' },
  { id: 'd', title: 'Delta', author: 'D. Author', cover_display_url: 'signed-d' },
];

test('same user, local date, and library always selects the same book', () => {
  const first = selectDailyBook(books, 'user-one', '2026-09-17', '2026-09-16');
  const rerender = selectDailyBook([...books], 'user-one', '2026-09-17', '2026-09-16');
  assert.equal(first.id, rerender.id);
});

test('unread books are preferred and an all-read library falls back to every eligible book', () => {
  const mixed = books.map((book) => ({ ...book, is_read: book.id !== 'b' }));
  assert.equal(selectDailyBook(mixed, 'user-one', '2026-09-17', '2026-09-16').id, 'b');
  const allRead = books.map((book) => ({ ...book, is_read: true }));
  assert.ok(allRead.some((book) => book.id === selectDailyBook(allRead, 'user-one', '2026-09-17', '2026-09-16').id));
});

test('the discovery shelf opens the active book and switches books from spines and arrows', () => {
  const source = readFileSync(new URL('../components/library-highlights.js', import.meta.url), 'utf8');
  assert.ok(source.includes('discoveryModules('));
  assert.ok(source.includes("data-state={state.open === index ? 'open' : 'closed'}"));
  assert.ok(source.includes('state.open === index ? open(card.book) : go(index)'));
  assert.ok(source.includes('at(elapsed, { open: null })'));
  assert.ok(source.includes('at(elapsed, { gap: next, pulled: next })'));
  assert.ok(source.includes('shelf-feed-nav'));
  assert.ok(!source.includes('discovery-demo-left'));
});

test('selection ignores source order and presentation state', () => {
  const expected = selectDailyBook(books, 'user-one', '2026-09-17', '2026-09-16');
  assert.equal(selectDailyBook(books.toReversed(), 'user-one', '2026-09-17', '2026-09-16').id, expected.id);
  assert.equal(selectDailyBook(books.toSorted((a, b) => a.title.localeCompare(b.title)), 'user-one', '2026-09-17', '2026-09-16').id, expected.id);
});

test('next local day is deterministic and avoids an immediate repeat', () => {
  const dayOne = selectDailyBook(books, 'user-one', '2026-09-17', '2026-09-16');
  const dayTwo = selectDailyBook(books, 'user-one', '2026-09-18', '2026-09-17');
  assert.notEqual(dayOne.id, dayTwo.id);
  assert.equal(selectDailyBook(books, 'user-one', '2026-09-18', '2026-09-17').id, dayTwo.id);
});

test('user identity participates in the deterministic choice', () => {
  const choices = new Set(['user-one', 'user-two', 'user-three', 'user-four']
    .map((user) => selectDailyBook(books, user, '2026-09-17', '2026-09-16').id));
  assert.ok(choices.size > 1);
});

test('deleted or malformed books are excluded and deletion recalculates the pick', () => {
  const candidates = [
    ...books,
    { id: 'broken', title: '', author: 'Nobody' },
    { id: 'archived', title: 'Archived', author: 'Nobody', archived_at: 'now' },
  ];
  assert.deepEqual(eligibleDailyBooks(candidates).map((book) => book.id), ['a', 'b', 'c', 'd']);
  const selected = selectDailyBook(books, 'user-one', '2026-09-17', '2026-09-16');
  const remaining = books.filter((book) => book.id !== selected.id);
  assert.notEqual(selectDailyBook(remaining, 'user-one', '2026-09-17', '2026-09-16').id, selected.id);
  assert.equal(selectDailyBook([{ ...selected, title: 'Edited title' }], 'user-one', '2026-09-17', '2026-09-16').id, selected.id);
});

test('local date keys use calendar fields and handle month boundaries', () => {
  const local = new Date(2026, 8, 1, 23, 30);
  assert.equal(localDateKey(local), '2026-09-01');
  assert.equal(previousLocalDateKey(local), '2026-08-31');
});

test('featured cover reuses an already-resolved signed URL', async () => {
  const cache = createSignedUrlCache();
  let signingCalls = 0;
  const generate = async () => { signingCalls += 1; return 'signed-cover'; };
  const libraryUrl = await cache.resolve('user', 'book-covers', 'cover', generate);
  const dailyUrl = await cache.resolve('user', 'book-covers', 'cover', generate);
  assert.equal(dailyUrl, libraryUrl);
  assert.equal(signingCalls, 1);
});

test('Today’s Pick performs no query, write, or navigation', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const highlight = readFileSync(new URL('../components/library-highlights.js', import.meta.url), 'utf8');
  assert.ok(app.includes('<Cover book={dailyBook} large priority />'));
  assert.ok(app.includes('lockDailyBook(books'));
  assert.ok(!highlight.includes('supabase'));
  // The only request is the day's Hot Topics (public, cached), never library data.
  assert.deepEqual(highlight.match(/fetch\([^)]*\)/g), ["fetch('/api/hot-topics', { signal: controller.signal })"]);
  assert.ok(!highlight.includes('href='));
});

test('feed arrows stay put: every details row has a fixed size, with or without a chip', () => {
  const css = readFileSync(new URL('../app/social-preview.css', import.meta.url), 'utf8');
  const rows = css.match(/\.shelf-feed-details ?\{[^}]*grid-template-rows:([^;]*);/g) || [];
  assert.ok(rows.length >= 2);
  // A fixed-height block with the arrows in the last, flexible row; row 1 (label + chip) is one chip high.
  for (const rule of rows) assert.ok(rule.includes('grid-template-rows:26px') && rule.includes('minmax(0,1fr)'), rule);
  assert.ok(css.includes('.shelf-feed-details > .shelf-feed-nav { align-self:end; }'));
});

test('phones hide the feed while searching; the selection bar keeps a non-clickable gap under the toolbar', () => {
  const css = readFileSync(new URL('../app/social-preview.css', import.meta.url), 'utf8');
  const globals = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.ok(css.includes('@media(max-width:600px){.shelf-feed[data-searching]{display:none}}'));
  assert.ok(app.includes('searching={Boolean(searchText.trim())}'));
  assert.ok(globals.includes('top: calc(env(safe-area-inset-top) + 21px + var(--toolbar-height, 62px));'));
  assert.ok(app.includes("document.documentElement.style.setProperty('--toolbar-height'"));
});
