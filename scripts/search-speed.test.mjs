import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeDeadline, stagedAttempts } from '../lib/book-search/staged-attempts.js';
import { discoveryCacheHours } from '../lib/book-search/search-service.js';

const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

test('a quick first search starts no extra searches', async () => {
  const started = [];
  const staged = stagedAttempts(3, (index) => { started.push(index); return later(10, index); }, { headStartMs: 60 });
  assert.equal(await staged.get(0), 0);
  await later(100);
  assert.deepEqual(started, [0]);
  assert.equal(await staged.get(1), 1); // still runs when the caller asks for it
  assert.deepEqual(started, [0, 1]);
  staged.stop();
});

test('a slow first search starts the others early, so they no longer wait in line', async () => {
  const started = [];
  const t0 = Date.now();
  const staged = stagedAttempts(3, (index) => { started.push(index); return later(index === 0 ? 200 : 150, index); }, { headStartMs: 50 });
  const answers = [await staged.get(0), await staged.get(1), await staged.get(2)];
  assert.deepEqual(answers, [0, 1, 2]);
  assert.deepEqual(started, [0, 1, 2]);
  // In line it would take 200 + 150 + 150 ms; started early, about 50 + 150 at most past the first.
  assert.ok(Date.now() - t0 < 330, `took ${Date.now() - t0} ms`);
  staged.stop();
});

test('an extra search that fails unread does not crash the request', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  const staged = stagedAttempts(2, (index) => (index === 0 ? later(80, 'first') : Promise.reject(new Error('service down'))), { headStartMs: 10 });
  assert.equal(await staged.get(0), 'first');
  staged.stop();
  await later(30);
  process.off('unhandledRejection', onUnhandled);
  assert.deepEqual(unhandled, []);
  await assert.rejects(staged.get(1), /service down/);
});

test('cache time: full answers 24 h (ISBN 30 days), partial answers 1 h, empty answers never', () => {
  const ok = { error: null, status: 200, records: [{ title: 'x' }] };
  assert.equal(discoveryCacheHours({ candidates: [{ title: 'x' }], groups: [ok] }), 24);
  assert.equal(discoveryCacheHours({ candidates: [{ title: 'x' }], groups: [ok] }, { isbn: true }), 720);
  assert.equal(discoveryCacheHours({ candidates: [{ title: 'x' }], groups: [ok, { error: 'http 429', records: [] }] }), 1);
  assert.equal(discoveryCacheHours({ candidates: [{ title: 'x' }], groups: [{ error: 'http 429', records: [] }] }), 0);
  assert.equal(discoveryCacheHours({ candidates: [], groups: [{ error: 'timeout', records: [] }] }), 0);
});

test('time limit: answers in time come through, slow ones give null, failures still fail', async () => {
  assert.equal(await beforeDeadline(later(10, 'books'), Date.now() + 200), 'books');
  const t0 = Date.now();
  assert.equal(await beforeDeadline(later(500, 'late'), Date.now() + 60), null);
  assert.ok(Date.now() - t0 < 300);
  assert.equal(await beforeDeadline(later(10, 'books'), Date.now() - 1), null);
  await assert.rejects(beforeDeadline(Promise.reject(new Error('down')), Date.now() + 100), /down/);
});

test('settled() waits for every started search, even failed ones', async () => {
  const staged = stagedAttempts(2, (index) => (index === 0 ? later(5, 'a') : Promise.reject(new Error('x'))), { headStartMs: 1 });
  await later(20);
  const results = await staged.settled();
  assert.deepEqual(results.map((result) => result.status), ['fulfilled', 'rejected']);
});

test('the search route stops waiting after 2.5 s once it has books, and finishes the rest after answering', async () => {
  const route = await readFile(new URL('../app/api/book-search/route.js', import.meta.url), 'utf8');
  assert.match(route, /const answerBudgetMs = 2500;/);
  assert.match(route, /index > 0 && fieldResults\.length > 0\s+\? await beforeDeadline\(staged\.get\(index\), startedAt \+ answerBudgetMs\)/);
  assert.match(route, /after\(\(\) => staged\.settled\(\)\);/);
});

test('the search route uses the staged attempts and the new cache time', async () => {
  const route = await readFile(new URL('../app/api/book-search/route.js', import.meta.url), 'utf8');
  assert.match(route, /const staged = stagedAttempts\(attempts\.length, \(index\) => discoverWithCache\(\.\.\.attempts\[index\]\)\);/);
  assert.match(route, /: await staged\.get\(index\);/);
  assert.match(route, /const ttlHours = discoveryCacheHours\(discovery, \{ isbn: Boolean\(context\.isbn\) \}\);/);
  assert.match(route, /if \(ttlHours > 0\) \{/);
});
