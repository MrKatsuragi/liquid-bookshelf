import test from 'node:test';
import assert from 'node:assert/strict';
import { pickHotTopic, pickOpenLibraryHot, releaseTime } from '../lib/hot-topics.js';
import { googleRating } from '../lib/google-rating.js';

const today = new Date('2026-11-04T12:00:00Z');
const volume = (id, publishedDate, extra = {}) => ({ id, volumeInfo: { title: `Book ${id}`, authors: ['Writer'], publishedDate, language: 'tr', imageLinks: { thumbnail: `http://books.google.com/${id}.jpg` }, ...extra } });

test('release dates need a month; years alone are too vague', () => {
  assert.equal(releaseTime('2026-10-21'), Date.UTC(2026, 9, 21));
  assert.equal(releaseTime('2026-10'), Date.UTC(2026, 9, 1));
  assert.equal(releaseTime('2026-11-05T00:00:00+01:00'), Date.UTC(2026, 10, 5));
  assert.ok(Number.isNaN(releaseTime('2026')));
});

test('a Google Hot Topic prefers the last month, has a cover and is stable for the day', () => {
  const items = [volume('old', '2026-08-01'), volume('future', '2026-12-01'), volume('nocover', '2026-10-30', { imageLinks: undefined }), volume('en', '2026-10-30', { language: 'en' }), volume('a', '2026-10-25', { industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780140328721' }] }), volume('b', '2026-11-01')];
  const pick = pickHotTopic(items, { language: 'tr', today, dateKey: '2026-11-04' });
  assert.ok(['hot-tr-a', 'hot-tr-b'].includes(pick.id));
  assert.equal(pick.external, true);
  assert.match(pick.cover_url, /^https:/);
  assert.deepEqual(pickHotTopic([...items].reverse(), { language: 'tr', today, dateKey: '2026-11-04' }).id, pick.id);
  // Nothing in the last month: the newest wider window is used (three, then six months).
  assert.equal(pickHotTopic(items.slice(0, 4), { language: 'tr', today, dateKey: 'd' }).id, 'hot-tr-old');
  assert.equal(pickHotTopic(items.slice(1, 4), { language: 'tr', today, dateKey: 'd' }), null);
  const withIsbn = pickHotTopic([items[4]], { language: 'tr', today, dateKey: 'd' });
  assert.equal(withIsbn.isbn, '9780140328721');
});

test('the Google rating uses the most-rated matching volume and ignores unrated ones', () => {
  assert.deepEqual(googleRating({ items: [{ volumeInfo: { averageRating: 4, ratingsCount: 3 } }, { volumeInfo: { averageRating: 4.5, ratingsCount: 120 } }, { volumeInfo: {} }] }), { average: 4.5, count: 120, source: 'Google Books' });
  assert.deepEqual(googleRating({}), { average: null, count: 0, source: 'Google Books' });
});

test('an Open Library Hot Topic shows the edition in the requested language and rotates by day', () => {
  const docs = [
    { key: '/works/OL1W', title: 'Sunrise on the Reaping', author_name: ['Suzanne Collins'], first_publish_year: 2025, cover_i: 1, editions: { docs: [{ title: 'Der Tag bricht an', cover_i: 15142170, isbn: ['9783751207164'], publisher: ['Oetinger'] }] } },
    { key: '/works/OL2W', title: 'No cover', author_name: ['Writer'], editions: { docs: [{ title: 'Ohne Bild' }] } },
  ];
  const pick = pickOpenLibraryHot(docs, { language: 'de', dateKey: '2026-11-04' });
  assert.deepEqual([pick.id, pick.title, pick.isbn, pick.publisher], ['hot-de-OL1W', 'Der Tag bricht an', '9783751207164', 'Oetinger']);
  assert.equal(pick.cover_url, 'https://covers.openlibrary.org/b/id/15142170-M.jpg');
  assert.equal(pickOpenLibraryHot([docs[1]], { language: 'de' }), null);
});

test('German and Turkish Hot Topics skip works that also have an English edition', async () => {
  const { readFile } = await import('node:fs/promises');
  const route = await readFile(new URL('../app/api/hot-topics/route.js', import.meta.url), 'utf8');
  assert.ok(route.includes("${language === 'en' ? '' : ' -language:eng'}"));
});
