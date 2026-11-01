import assert from 'node:assert/strict';
import test from 'node:test';
import { enrichSuggestionCovers, fetchSuggestionCover, suggestionCoverKey, withEnrichedCover } from '../lib/book-search/cover-enrichment.js';

function coverFetcher(log, url = 'https://example.test/cover.jpg') {
  return async (request) => {
    log.push(request);
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { ok: true, json: async () => ({ cover: { url } }) };
  };
}

test('only the top five results without covers are looked up, three at a time', async () => {
  const log = [];
  let active = 0;
  let peak = 0;
  const fetcher = async (request) => {
    log.push(request);
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
    return { ok: true, json: async () => ({ cover: { url: `https://example.test/${log.length}.jpg` } }) };
  };
  const results = Array.from({ length: 8 }, (_, index) => ({ id: `a${index}`, title: `Alpha ${index}`, author: 'Writer' }));
  results[1].cover_url = 'https://example.test/existing.jpg';
  const seen = [];
  await enrichSuggestionCovers(results, { fetcher, onCover: (book) => seen.push(book.id) });
  assert.equal(log.length, 4);
  assert.ok(peak <= 3);
  assert.deepEqual(seen.sort(), ['a0', 'a2', 'a3', 'a4']);
});

test('the same key is requested once, even concurrently and after a failure', async () => {
  const log = [];
  const book = { id: 'b1', title: 'Beta Unique Title', author: 'Writer' };
  const [first, second] = await Promise.all([
    fetchSuggestionCover(book, { fetcher: coverFetcher(log) }),
    fetchSuggestionCover({ ...book, id: 'b2' }, { fetcher: coverFetcher(log) }),
  ]);
  assert.equal(first.url, second.url);
  assert.equal(log.length, 1);

  const missing = { id: 'c1', title: 'Gamma Missing Cover', author: 'Writer' };
  const failing = async (request) => { log.push(request); return { ok: false, json: async () => ({}) }; };
  assert.equal(await fetchSuggestionCover(missing, { fetcher: failing }), null);
  assert.equal(await fetchSuggestionCover(missing, { fetcher: failing }), null);
  assert.equal(log.length, 2);
});

test('stale searches drop their covers', async () => {
  let current = true;
  const seen = [];
  const results = [{ id: 'd1', title: 'Delta Stale Search', author: 'Writer' }];
  const pending = enrichSuggestionCovers(results, { fetcher: coverFetcher([]), isCurrent: () => current, onCover: (book) => seen.push(book.id) });
  current = false;
  await pending;
  assert.deepEqual(seen, []);
});

test('enriched suggestions expose the cover to the selection helpers', () => {
  const book = { id: 'e1', title: 'Epsilon', author: 'Writer' };
  assert.equal(suggestionCoverKey(book), 'title:epsilon|author:writer');
  assert.equal(withEnrichedCover(book, { url: 'https://example.test/e.jpg' }).displayCover, 'https://example.test/e.jpg');
  assert.equal(suggestionCoverKey({ ...book, isbn: '978-0-14-044913-6' }), 'isbn:9780140449136');
});
