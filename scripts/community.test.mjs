import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalBook, validRating, ratingSummary, safePublicProfile, previewDemoAllowed, summaryAfterRating } from '../lib/community/model.js';
import { authorSuggestions, titleSuggestions } from '../lib/book-search/field-adapters.js';
import { buildDnbCql } from '../lib/book-search/providers/dnb.js';
import { readCommunityBody, sameCommunityOrigin } from '../lib/community/request.js';
import { appSource } from './app-source.mjs';
test('community origin check supports the browser host and rejects cross-origin requests', () => {
  assert.ok(sameCommunityOrigin(new Request('http://0.0.0.0:3010/api/community', { headers: { host: 'localhost:3010', origin: 'http://localhost:3010' } })));
  assert.equal(sameCommunityOrigin(new Request('https://preview.example/api/community', { headers: { origin: 'https://evil.example' } })), false);
});
test('community body is byte-bounded even without Content-Length; malformed JSON is rejected', async () => {
  assert.deepEqual(await readCommunityBody(new Request('https://preview.example', { method: 'POST', body: '{"body":"Hello"}' })), { body: 'Hello' });
  await assert.rejects(readCommunityBody(new Request('https://preview.example', { method: 'POST', body: 'x'.repeat(16001) })), error => error.status === 413);
  await assert.rejects(readCommunityBody(new Request('https://preview.example', { method: 'POST', body: '{invalid' })), error => error.status === 400);
});
test('canonical identity unifies ISBN10/13 and excludes private library IDs', () => {
  const a = canonicalBook({ id: 'private-a', isbn: '0-14-032872-6', title: 'Matilda', author: 'Roald Dahl' });
  const b = canonicalBook({ id: 'private-b', isbn: '9780140328721', title: 'Matilda', author: 'Roald Dahl' });
  assert.equal(a.canonical_key, b.canonical_key);
  assert.equal(canonicalBook({ title: 'Matilda', author: 'Roald Dahl' }), null);
  assert.notEqual(canonicalBook({ isbn: '9780140328721' }).canonical_key, canonicalBook({ isbn: '9780307277671' }).canonical_key);
  assert.equal(canonicalBook({ title: 'A', author: 'B', sourceIds: { openLibraryEdition: 'OL123M' } }).canonical_key, 'provider:openlibrary:OL123M');
});
test('metadata fallback requires edition evidence and separates editions', () => {
  const book = { title: 'A', author: 'B', publisher: 'C', language: 'en', year: '2000' };
  assert.ok(canonicalBook(book).approximate);
  assert.notEqual(canonicalBook(book).canonical_key, canonicalBook({ ...book, language: 'de' }).canonical_key);
  assert.equal(canonicalBook(book, { allowMetadata: false }), null);
});
test('all ten half-star values work; invalid ratings and fabricated averages do not', () => {
  for (let value = .5; value <= 5; value += .5) assert.ok(validRating(value));
  assert.ok(validRating(0)); // 0 is the explicit clear-rating request
  for (const value of [-0.5, 5.5, .25, .75, .51, NaN, Infinity, '4', '0', null, undefined, false]) assert.equal(validRating(value), false);
  assert.equal(ratingSummary([{ rating: 0 }, { rating: 4 }]).count, 1);
  assert.deepEqual(ratingSummary([]), { count: 0, average: null });
  assert.deepEqual(ratingSummary([{ rating: .5 }, { rating: 4.5 }]), { count: 2, average: 2.5 });
});
test('title and author adapters never mix result types and normalize Turkish text', () => {
  const rows = [{ title: 'Suç ve Ceza', author: 'Fyodor Dostoyevsky' }, { title: 'Dostluk', author: 'Ada Reader' }, { title: 'Another edition', author: 'Fyodor Dostoyevsky' }];
  assert.deepEqual(titleSuggestions(rows, 'dost').map(row => row.title), ['Dostluk']);
  assert.deepEqual(authorSuggestions(rows, 'dost').map(book => book.title), ['Another edition', 'Suç ve Ceza']);
  assert.equal(titleSuggestions(rows, 'suc').length, 1);
  assert.deepEqual(titleSuggestions(rows, ''), []);
  assert.equal(buildDnbCql('dost', { field: 'author' }), 'PER="dost"');
});
test('public profile projection excludes emails, paths and auth data', () => {
  assert.deepEqual(safePublicProfile({ username: 'Reader', profile_avatar_id: 'male-1', email: 'private', avatar_path: 'secret', user_metadata: {} }), { username: 'Reader', avatarId: 'male-1' });
});
test('synthetic social content cannot appear on Production host or deployment', () => {
  assert.ok(previewDemoAllowed({ vercelEnv: 'preview', hostname: 'example.vercel.app' }));
  assert.equal(previewDemoAllowed({ vercelEnv: 'production', hostname: 'example.vercel.app' }), false);
  assert.equal(previewDemoAllowed({ vercelEnv: 'preview', hostname: 'www.liquidbookshelf.com' }), false);
  assert.equal(previewDemoAllowed({ vercelEnv: 'preview', hostname: 'liquid-bookshelf-reader-1234s-projects.vercel.app' }), false);
  assert.equal(previewDemoAllowed({ vercelEnv: 'preview', hostname: 'liquid-bookshelf-git-main-reader-1234s-projects.vercel.app' }), false);
  assert.ok(previewDemoAllowed({ vercelEnv: 'preview', hostname: 'liquid-bookshelf-op4u966jv-reader-1234s-projects.vercel.app' }));
  assert.ok(previewDemoAllowed({ vercelEnv: 'preview', hostname: 'liquid-bookshelf-git-preview-feed-reader-1234s-projects.vercel.app' }));
  assert.equal(previewDemoAllowed({ nodeEnv: 'production', hostname: 'localhost' }), false);
});
test('only detail/editor load community; identity is pinned across private edits; APIs derive session user', () => {
  const app = appSource();
  const card = app.slice(app.indexOf('function BookCard('), app.indexOf('function BookMenu('));
  assert.doesNotMatch(card, /BookCommunity|api\/community/);
  assert.match(app, /setModal\('view'\)/); assert.match(app, /onCancelEdit=/);
  const route = readFileSync(new URL('../app/api/community/route.js', import.meta.url), 'utf8');
  assert.match(route, /user_id: user.id/); assert.doesNotMatch(route, /input.user_id/);
  assert.match(route, /limit\(31\)/); assert.match(route, /if \(!enabled\(\)\)/);
});

test('Preview community mode short-circuits before fetch and sanitizes live errors', () => {
  const source = readFileSync(new URL('../components/book-community.js', import.meta.url), 'utf8');
  const demoBranch = source.indexOf("if (communityMode === 'demo')");
  assert.ok(demoBranch > 0); assert.ok(source.indexOf('demoCommunity(key)', demoBranch) < source.indexOf('fetch(`/api/community', demoBranch));
  assert.match(source, /communityLoadFailed/);
  assert.doesNotMatch(source, /Unexpected token|response.text()|innerHTML/);
});

test('community deletes are scoped to the session user and every user-facing string is translated', async () => {
  const route = readFileSync(new URL('../app/api/community/route.js', import.meta.url), 'utf8');
  const del = route.slice(route.indexOf('export async function DELETE'), route.indexOf('export async function POST'));
  assert.ok(del.includes('sameCommunityOrigin(request)') && del.includes('!enabled()') && del.includes("eq('user_id', user.id)") && del.includes('404'));
  assert.ok(route.includes(".from('public_book_ratings').delete().eq('public_book_id', found.data.id).eq('user_id', user.id)"));
  const { dictionaries } = await import('../lib/i18n.js');
  const source = readFileSync(new URL('../components/book-community.js', import.meta.url), 'utf8');
  const used = [...source.matchAll(/'((?:community|social)[A-Za-z]+)'/g)].map(match => match[1]);
  assert.ok(used.length > 15);
  for (const key of new Set(used)) for (const language of ['en', 'tr', 'de']) assert.ok(dictionaries[language][key], `${language} is missing ${key}`);
});

test('rating drag maps against the stars rect, not the surrounding box', async () => {
  const { ratingFromPointer } = await import('../lib/community/rating-pointer.js');
  const rect = { left: 100, width: 150 }; // five 30px stars
  assert.equal(ratingFromPointer(100, rect, 6, false), 0.5);
  assert.equal(ratingFromPointer(114, rect, 6, false), 0.5);
  assert.equal(ratingFromPointer(116, rect, 6, false), 1);
  assert.equal(ratingFromPointer(175, rect, 6, false), 2.5);
  assert.equal(ratingFromPointer(250, rect, 6, false), 5);
  assert.equal(ratingFromPointer(900, rect, 6, true), 5); // beyond the last star clamps
  assert.equal(ratingFromPointer(90, rect, 6, false), 0.5); // no clear unless a drag really moved
  assert.equal(ratingFromPointer(90, rect, 6, true), 0);
  assert.equal(ratingFromPointer(96, rect, 6, true), 0.5); // within the threshold
  const source = (await import('node:fs')).readFileSync(new URL('../components/book-community.js', import.meta.url), 'utf8');
  assert.ok(source.includes('ratingFromPointer(clientX, group.current.getBoundingClientRect()'));
  assert.ok(!source.includes('communityChooseStar')  || source.includes('aria-describedby={hintId}'));
});
test('a new rating updates the summary immediately and can be undone', () => {
  assert.deepEqual(summaryAfterRating({ average: null, count: 0 }, 4), { count: 1, average: 4 });
  assert.deepEqual(summaryAfterRating({ average: 4, count: 2 }, 5, 3), { count: 2, average: 5 });
  assert.deepEqual(summaryAfterRating({ average: 4, count: 2 }, 0, 3), { count: 1, average: 5 });
  assert.deepEqual(summaryAfterRating({ average: 3, count: 1 }, null, 3), { count: 0, average: null });
  assert.equal(summaryAfterRating(null, 4), null);
  const source = readFileSync(new URL('../components/book-community.js', import.meta.url), 'utf8');
  const write = source.slice(source.indexOf('async function write'), source.indexOf('async function removeComment'));
  assert.ok(write.indexOf('setRating(value.rating || null); setData') < write.indexOf("fetch('/api/community'"), 'rating shows before the request');
  assert.match(write, /setRating\(previousRating\)/, 'a failed save restores the previous rating');
});

test('one account can post at most 5 comments a minute; ratings are not limited', () => {
  const route = readFileSync(new URL('../app/api/community/route.js', import.meta.url), 'utf8');
  assert.match(route, /const commentsPerUser = createRateLimiter\(\{ limit: 5, windowMs: 60 \* 1000 \}\);/);
  const post = route.slice(route.indexOf('export async function POST'));
  const check = post.indexOf("input.action === 'comment' && commentsPerUser.hit(user.id)");
  assert.ok(check > 0 && check < post.indexOf(".from('public_book_comments').insert"), 'limit runs before the comment is saved');
  assert.ok(check > post.indexOf('if (!user)'), 'limit is per signed-in account');
});
