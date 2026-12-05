import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDiscoverQueries, cleanDiscoverName, discoverQueryString, parseDiscoverParams, pickDiscoverSeeds, shapeDiscoverItems, shapeDiscoverSections } from '../lib/discover.js';

test('discover params: unknown filters fall back, names are cleaned and capped', () => {
  const params = parseDiscoverParams(new URLSearchParams({ filter: 'klingon', author: ' Franz  "Kafka" OR title:(x)\u0000 ', owned: '***', series: 'a'.repeat(300) }));
  assert.equal(params.filter, 'all');
  assert.equal(params.author, 'Franz Kafka OR title x');
  assert.equal(params.owned, '');
  assert.equal(params.series.length, 100);
  assert.equal(parseDiscoverParams(new URLSearchParams({ filter: 'tur' })).filter, 'tur');
  assert.equal(cleanDiscoverName('Sabahattin Ali'), 'Sabahattin Ali');
  assert.equal(cleanDiscoverName('12345'), '');
});

test('discover queries: only Open Library, one per row, author rows only with a name', () => {
  const plain = buildDiscoverQueries({ filter: 'all', year: 2026 });
  assert.deepEqual(plain.map((query) => query.id), ['popular', 'new', 'short', 'classics', 'awards', 'comics']);
  assert.ok(plain.every((query) => query.url.startsWith('https://openlibrary.org/')));
  assert.match(plain[0].url, /trending\/weekly/);

  const turkish = buildDiscoverQueries({ filter: 'tur', author: 'Orhan Pamuk', owned: 'Elif Şafak', series: 'Harry Potter', year: 2026 });
  assert.deepEqual(turkish.map((query) => query.id), ['popular', 'because', 'authors', 'new', 'series', 'short', 'classics', 'awards', 'comics']);
  const because = new URL(turkish[1].url);
  assert.equal(because.searchParams.get('author'), 'Orhan Pamuk');
  assert.equal(because.searchParams.get('q'), 'language:tur');
  assert.match(new URL(turkish[3].url).searchParams.get('q'), /language:tur -language:eng first_publish_year:\[2025 TO 2026\]/);

  const comics = buildDiscoverQueries({ filter: 'comics', year: 2026 });
  assert.deepEqual(comics.map((query) => query.id), ['popular', 'new', 'comics']);
});

test('discover sections: bad docs, duplicates and empty or failed rows are dropped', () => {
  const good = { key: '/works/OL1W', title: 'Der Process', author_name: ['Franz Kafka'], cover_i: 42, first_publish_year: 1925 };
  const sections = shapeDiscoverSections([
    { id: 'popular', data: { works: [good, good, { ...good, key: '/works/OL2W', cover_i: undefined }, { ...good, key: '/works/OL3W', title: 'Buy | cheap | now' }, { ...good, key: 'javascript:x' }] } },
    { id: 'new', data: null },
    { id: 'classics', data: { docs: [] } },
    { id: 'evil', data: { docs: [good] } },
  ]);
  assert.deepEqual(sections, [{ id: 'popular', items: [{ key: '/works/OL1W', title: 'Der Process', author: 'Franz Kafka', cover: 'https://covers.openlibrary.org/b/id/42-M.jpg', year: 1925 }] }]);
});

test('discover seeds: most-read author, a different owned author, an unfinished series', () => {
  const books = [
    { title: 'A', author: 'Franz Kafka', is_read: true, series: 'Saga' },
    { title: 'B', author: 'Franz Kafka; Max Brod', is_read: true },
    { title: 'C', author: 'Hermann Hesse', is_read: true },
    { title: 'D', author: 'Orhan Pamuk', is_read: false, series: 'Saga' },
    { title: 'E', author: 'Orhan Pamuk', is_read: false },
    { title: 'F', author: 'Franz Kafka', is_read: false },
    { title: 'G', author: 'Someone Else', status: 'suggested' },
    { title: 'H', author: 'Someone Else', status: 'suggested' },
    { title: 'I', author: 'Someone Else', status: 'suggested' },
  ];
  assert.deepEqual(pickDiscoverSeeds(books), { author: 'Franz Kafka', owned: 'Orhan Pamuk', series: 'Saga' });
  assert.deepEqual(pickDiscoverSeeds([]), { author: '', owned: '', series: '' });
  assert.equal(discoverQueryString({ filter: 'ger', author: 'Franz Kafka', owned: '' }), 'filter=ger&author=Franz+Kafka');
});

test('discover keys exist in every language', () => {
  const source = readFileSync(new URL('../lib/i18n.js', import.meta.url), 'utf8');
  for (const key of ['discoverTitle', 'discoverBecauseYouRead', 'discoverSeeAll', 'discoverComics', 'discoverLoading']) {
    assert.equal(source.match(new RegExp(`\\b${key}:`, 'g'))?.length, 3, key);
  }
});

test('with a language chip, rows show the edition in that language (title and cover)', () => {
  const query = buildDiscoverQueries({ filter: 'tur', author: 'J. K. Rowling' }).find((item) => item.id === 'because');
  const params = new URL(query.url).searchParams;
  assert.equal(params.get('q'), 'language:tur');
  assert.equal(params.get('lang'), 'tr');
  assert.ok(params.get('fields').includes('editions.title'));
  assert.ok(!new URL(buildDiscoverQueries({ filter: 'all', author: 'J. K. Rowling' }).find((item) => item.id === 'because').url).searchParams.get('fields').includes('editions'));
  const [item] = shapeDiscoverItems([{ key: '/works/OL82537W', title: 'Harry Potter and the Chamber of Secrets', author_name: ['J. K. Rowling'], cover_i: 1, editions: { docs: [{ title: 'Harry Potter ve Sırlar Odası', cover_i: 3236137 }] } }]);
  assert.equal(item.title, 'Harry Potter ve Sırlar Odası');
  assert.equal(item.cover, 'https://covers.openlibrary.org/b/id/3236137-M.jpg');
});
