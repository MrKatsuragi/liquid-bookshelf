import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCoverCandidates,
  filterByEditionLanguage,
  mergeCandidates,
  normalizeCandidate,
  toClientCandidate,
  rankCandidates,
} from '../lib/book-search/candidates.js';
import { canCacheDiscovery } from '../lib/book-search/search-service.js';
import { classifyLiveSearch } from '../lib/book-search/quality.js';
import {
  extractBookBarcode,
  extractValidIsbn,
  isValidIsbn,
  normalizeIsbn,
} from '../lib/book-search/isbn.js';
import { buildSearchContext, findSeriesIntent } from '../lib/book-search/query.js';
import { settleProviderCalls } from '../lib/book-search/search-service.js';
import { normalizeSearchText } from '../lib/book-search/text.js';
import { normalizeGoogleVolume } from '../lib/book-search/providers/google-books.js';
import { normalizeOpenLibraryEdition } from '../lib/book-search/providers/open-library.js';
import { buildDnbCql } from '../lib/book-search/providers/dnb.js';

test('ISBN-10 and ISBN-13 normalization validates check digits', () => {
  assert.equal(normalizeIsbn('0-306-40615-2'), '0306406152');
  assert.equal(normalizeIsbn(' 978 0 306 40615 7 '), '9780306406157');
  assert.equal(isValidIsbn('0-306-40615-2'), true);
  assert.equal(isValidIsbn('978-0-306-40615-7'), true);
  assert.equal(isValidIsbn('978-0-306-40615-8'), false);
  assert.equal(extractValidIsbn('ISBN: 978-0-306-40615-7'), '9780306406157');
});

test('barcode extraction accepts only valid 978/979 EAN-13 book codes', () => {
  assert.equal(extractBookBarcode('9780306406157'), '9780306406157');
  assert.equal(extractBookBarcode('4006381333931'), '');
  assert.equal(extractBookBarcode('9780306406158'), '');
});

test('DNB exact-edition lookup uses the ISBN index exposed by SRU Explain', () => {
  assert.equal(buildDnbCql('9783453322097', { isbn: '9783453322097' }), 'isbn="9783453322097"');
});

test('search normalization handles Turkish, German, punctuation, and whitespace', () => {
  assert.equal(normalizeSearchText('Suç ve Ceza'), normalizeSearchText(' Suc-ve   Ceza '));
  assert.equal(normalizeSearchText('Kürk Mantolu Madonna'), normalizeSearchText('Kurk Mantolu Madonna'));
  assert.equal(normalizeSearchText('Schuld und Sühne'), normalizeSearchText('SCHULD UND SUHNE'));
  assert.equal(normalizeSearchText("Assassin’s Creed"), normalizeSearchText('Assassins Creed'));
});

test('provider normalizers retain edition metadata', () => {
  const context = buildSearchContext({ query: 'Saftirik', uiLocale: 'tr' });
  const google = normalizeGoogleVolume({
    id: 'g1',
    volumeInfo: {
      title: 'Saftirik', authors: ['Jeff Kinney'], language: 'tr', publisher: 'Epsilon',
      publishedDate: '2013-01-01', industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780306406157' }],
      imageLinks: { thumbnail: 'http://books.google.com/books/content?id=g1' },
    },
  }, context, 0);
  const openLibrary = normalizeOpenLibraryEdition(
    { key: '/works/OL1W', title: 'Diary of a Wimpy Kid', author_name: ['Jeff Kinney'] },
    { key: '/books/OL1M', title: 'Saftirik', language: ['tur'], isbn: ['9780306406157'], publisher: ['Epsilon'], publish_date: ['2013'] },
    context,
    0,
  );
  assert.equal(google.language, 'tr');
  assert.equal(openLibrary.sourceIds.openLibraryEdition, 'OL1M');
  assert.equal(openLibrary.title, 'Saftirik');
});

test('same ISBN merges providers while distinct language editions remain separate', () => {
  const context = buildSearchContext({ query: 'Saftirik', uiLocale: 'tr' });
  const merged = mergeCandidates([
    { id: 'g', source: 'Google Books', title: 'Diary of a Wimpy Kid', authors: ['Jeff Kinney'], language: 'en', isbn13: '9780306406157' },
    { id: 'ol', source: 'Open Library Edition', title: 'Saftirik', authors: ['Jeff Kinney'], language: 'tr', publisher: 'Epsilon', isbn13: '9780306406157' },
    { id: 'de', source: 'DNB SRU', title: 'Gregs Tagebuch', authors: ['Jeff Kinney'], language: 'de', publisher: 'Baumhaus', publicationYear: '2008' },
  ], context);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged.find((book) => book.isbn13)?.sources.sort(), ['Google Books', 'Open Library Edition']);
  assert.equal(merged.find((book) => book.isbn13)?.title, 'Saftirik');
  assert.equal(merged.some((book) => book.language === 'de'), true);
});

test('missing provider language is inferred only from strong localized edition evidence', () => {
  const context = buildSearchContext({ query: 'Saftirik', uiLocale: 'en', languageFilter: 'tr' });
  const [candidate] = mergeCandidates([{
    id: 'ol-tr',
    source: 'Open Library Edition',
    title: "Saftirik Greg'in Gunlugu 1. Kitap",
    authors: ['Jeff Kinney'],
    publisher: 'Epsilon Yayinlari',
    isbn13: '9789944821117',
  }], context);
  assert.equal(candidate.language, 'tr');
  assert.equal(filterByEditionLanguage([candidate], 'tr').length, 1);

  const [english] = mergeCandidates([{
    id: 'ol-en',
    source: 'Open Library Edition',
    title: 'Diary of a Wimpy Kid',
    authors: ['Jeff Kinney'],
    isbn13: '9780141324906',
  }], context);
  assert.equal(english.language, 'en');

  const [swedish] = mergeCandidates([{
    id: 'ol-sv',
    source: 'Open Library Edition',
    title: 'Metro 2033',
    authors: ['Dmitri Glukhovski'],
    publisher: 'Pocketforlaget',
    isbn13: '9789186675219',
  }], context);
  assert.equal(swedish.language, '');
});

test('ranking favors exact intent and UI locale without filtering other languages', () => {
  const context = buildSearchContext({ query: 'Crime and Punishment', uiLocale: 'de', languageFilter: 'all' });
  const ranked = rankCandidates(mergeCandidates([
    { id: 'weak', source: 'Google Books', title: 'Crime Stories', authors: ['Someone Else'], language: 'en' },
    { id: 'exact-en', source: 'Google Books', title: 'Crime and Punishment', authors: ['Fyodor Dostoevsky'], language: 'en', isbn13: '9780306406157' },
    { id: 'exact-de', source: 'DNB SRU', title: 'Schuld und Sühne', authors: ['Fyodor Dostoevsky'], language: 'de', publisher: 'dtv' },
  ], context), context);
  assert.equal(ranked[0].author, 'Fyodor Dostoevsky');
  assert.equal(ranked.some((book) => book.language === 'en'), true);
  assert.equal(ranked.some((book) => book.language === 'de'), true);
  assert.deepEqual(filterByEditionLanguage(ranked, 'de').map((book) => book.language), ['de']);
});

test('localized provider variants retain the intended author and reject unrelated alias matches', () => {
  const context = buildSearchContext({ query: 'The Witcher', uiLocale: 'tr', languageFilter: 'tr', mode: 'deep' });
  assert.equal(context.providerVariants.some((variant) => variant.includes('Son Dilek Andrzej Sapkowski')), true);
  const ranked = rankCandidates(mergeCandidates([
    { id: 'witcher', source: 'Open Library Edition', title: 'Son Dilek', authors: ['Andrzej Sapkowski'], language: 'tr' },
    { id: 'unrelated', source: 'Open Library Edition', title: 'Efsuncu Baba', authors: ['Huseyin Rahmi Gurpinar'], language: 'tr' },
  ], context), context);
  assert.equal(ranked[0].id, 'witcher');

  const metroContext = buildSearchContext({ query: 'Metro 2033', mode: 'deep' });
  const [metro] = mergeCandidates([{
    id: 'metro-tr', source: 'Open Library Edition', title: 'Metro 2033',
    publisher: 'Panama Yayincilik', isbn13: '9786059127349', series: 'Metro',
  }], metroContext);
  assert.equal(metro.author, 'Dmitry Glukhovsky');
});

test('ISBN-only searches do not inherit an unrelated series intent', () => {
  assert.equal(findSeriesIntent(''), null);
  assert.equal(buildSearchContext({ isbn: '9783453322097' }).intent, null);
});

test('provider failure does not discard successful provider results', async () => {
  const groups = await settleProviderCalls([
    { provider: { id: 'broken', label: 'Broken' }, execute: async () => { throw new Error('offline'); } },
    { provider: { id: 'good', label: 'Good' }, execute: async () => ({ provider: 'Good', records: [{ title: 'Found' }], status: 200 }) },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].records.length, 0);
  assert.equal(groups[1].records[0].title, 'Found');
});

test('degraded provider discovery is not persisted in the metadata cache', () => {
  assert.equal(canCacheDiscovery({ candidates: [{ title: 'Found' }], groups: [{ error: 'http 429' }] }), false);
  assert.equal(canCacheDiscovery({ candidates: [{ title: 'Found' }], groups: [{ error: null, status: 200 }] }), true);
});

test('live benchmark classifies relevant fallback results separately from genuine failures', () => {
  const fallback = classifyLiveSearch({
    query: 'The Witcher',
    language: 'tr',
    rows: [],
    diagnostics: {
      providers: [{ provider: 'Google Books', failed: true, status: 429 }],
      top15: [{ title: 'The witcher - Der letzte Wunsch', author: 'Sapkowski, Andrzej' }],
    },
  });
  assert.equal(fallback, 'EXTERNAL_PROVIDER_DEGRADED');
  assert.equal(classifyLiveSearch({
    query: 'The Witcher',
    language: 'tr',
    rows: [],
    diagnostics: { providers: [], top15: [] },
  }), 'FAIL');
});

test('cover candidates deduplicate provider IDs without reordering selection', () => {
  const candidates = buildCoverCandidates([
    { id: 'one', title: 'One', authors: ['A'], author: 'A', source: 'Google Books', sources: ['Google Books'], coverUrl: 'https://books.google.com/books/content?id=abc&zoom=1', sourceIds: { googleBooks: 'abc' }, score: 5 },
    { id: 'duplicate', title: 'One', authors: ['A'], author: 'A', source: 'Google Books', sources: ['Google Books'], coverUrl: 'https://books.google.com/books/content?id=abc&zoom=2', sourceIds: { googleBooks: 'abc' }, score: 4 },
    { id: 'two', title: 'Two', authors: ['B'], author: 'B', source: 'Open Library Edition', sources: ['Open Library Edition'], coverUrl: 'https://covers.openlibrary.org/b/id/123-L.jpg', sourceIds: { openLibraryEdition: 'OL2M' }, score: 3 },
  ]);
  assert.deepEqual(candidates.map((candidate) => candidate.id), ['one', 'two']);
});

test('ISBN merge preserves a valid cover when the other provider has none', () => {
  const withCover = {
    id: 'with-cover',
    title: 'Metro 2033',
    author: 'Dmitry Glukhovsky',
    source: 'Google Books',
    isbn13: '9786059127349',
    coverUrl: 'http://books.google.com/books/content?id=metro&zoom=1',
  };
  const withoutCover = {
    id: 'without-cover',
    title: 'Metro 2033',
    author: 'Dmitry Glukhovsky',
    source: 'Open Library Edition',
    isbn13: '9786059127349',
  };

  for (const order of [[withCover, withoutCover], [withoutCover, withCover]]) {
    const [merged] = mergeCandidates(order);
    assert.equal(merged.coverUrl, 'https://books.google.com/books/content?id=metro&zoom=1');
    assert.equal(toClientCandidate(merged).cover_url, merged.coverUrl);
  }
});

test('same-edition cover alternatives stay valid and stable', () => {
  const merged = mergeCandidates([
    {
      id: 'a', title: 'One Piece', source: 'Google Books', isbn13: '9780306406157',
      coverUrl: 'https://books.google.com/books/content?id=one&zoom=1',
    },
    {
      id: 'b', title: 'One Piece', source: 'Open Library Edition', isbn13: '9780306406157',
      coverUrl: 'https://covers.openlibrary.org/b/id/123-L.jpg',
    },
  ])[0];

  assert.deepEqual(merged.coverCandidates.map((cover) => cover.url), [
    'https://covers.openlibrary.org/b/id/123-L.jpg',
    'https://books.google.com/books/content?id=one&zoom=1',
  ]);
  assert.deepEqual(buildCoverCandidates([merged]).map((candidate) => candidate.cover_url), merged.coverCandidates.map((cover) => cover.url));
});

test('legacy cached cover aliases normalize into the canonical cover model', () => {
  const candidate = normalizeCandidate({
    title: 'Suç ve Ceza',
    cover_url: 'http://covers.openlibrary.org/b/id/456-M.jpg',
    source: 'Open Library Edition',
  });

  assert.equal(candidate.coverUrl, 'https://covers.openlibrary.org/b/id/456-M.jpg');
  assert.equal(candidate.coverCandidates[0].url, candidate.coverUrl);
});
