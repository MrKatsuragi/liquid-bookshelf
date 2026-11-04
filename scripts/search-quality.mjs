import { classifyLiveSearch } from '../lib/book-search/quality.js';

const cases = [
  ['Saftirik', ['tr', 'en', 'de', 'all']],
  ['Diary of a Wimpy Kid', ['tr', 'en', 'de', 'all']],
  ['The Witcher', ['tr', 'en', 'de', 'all']],
  ['The Witcher 1', ['tr', 'en', 'de', 'all']],
  ['Metro 2033', ['tr', 'en', 'de', 'all']],
  ['Sefiller', ['tr', 'en', 'de', 'all']],
  ['Les Miserables', ['tr', 'en', 'de', 'all']],
  ['Kurk Mantolu Madonna', ['tr', 'en', 'de', 'all']],
  ['Seker Portakali', ['tr', 'en', 'de', 'all']],
  ['Tutunamayanlar', ['tr', 'en', 'de', 'all']],
  ['Dostoyevski', ['tr', 'en', 'de', 'all']],
  // Recent Turkish editions (need Google Books), typos, title + author, comics and manga.
  ['Kayıp Ağaçlar Adası', ['tr', 'all']],
  ['Dune Çöl Gezegeni', ['tr', 'all']],
  ['Anayurt Oteli', ['tr', 'all']],
  ['Kral Kaybederse', ['tr', 'all']],
  ['kurk mantlu madona', ['tr', 'all']],
  ['Az Hakan Günday', ['tr', 'all']],
  ['Naruto 1. Cilt', ['tr', 'all']],
  ['Death Note 1', ['tr', 'all']],
  ['Tex Sayı', ['tr', 'all']],
  ['Maus', ['tr', 'all']],
];

let failures = 0;
let degraded = 0;

for (const [query, languages] of cases) {
  for (const language of languages) {
    const startedAt = Date.now();
    const origin = process.env.SEARCH_BENCHMARK_ORIGIN || 'http://127.0.0.1:3001';
    const url = `${origin}/api/book-search?q=${encodeURIComponent(query)}&mode=deep&language=${language}&debug=1`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
    const payload = await response.json();
    const elapsedMs = Date.now() - startedAt;
    const rows = payload.results || [];
    const key = `${query}|${language}`;
    const classification = classifyLiveSearch({ query, language, rows, diagnostics: payload.diagnostics });
    if (classification === 'FAIL') {
      failures += 1;
      console.error(`FAIL ${key}: no relevant result or fallback evidence`);
    } else if (classification === 'EXTERNAL_PROVIDER_DEGRADED') {
      degraded += 1;
    }
    console.log(`\n${query} / ${language} / ${elapsedMs}ms / ${classification}`);
    console.log(`raw=${payload.diagnostics?.rawRecords ?? '-'} editions=${payload.diagnostics?.dedupedEditions ?? '-'} TR=${payload.diagnostics?.languageCounts?.turkish ?? 0} EN=${payload.diagnostics?.languageCounts?.english ?? 0} DE=${payload.diagnostics?.languageCounts?.german ?? 0} ALL=${payload.diagnostics?.languageCounts?.all ?? 0} covers=${payload.coverCandidates?.length ?? 0}`);
    rows.slice(0, 10).forEach((book, index) => {
      console.log(`${index + 1}. ${book.displayTitle || book.title} | ${book.displayAuthor || book.author} | ${book.displayLanguage || book.language || '-'} | ${book.displayPublisher || book.publisher || '-'} | ${book.year || '-'} | ${book.isbn || '-'} | ${book.source || '-'}`);
    });
  }
}

if (degraded > 0) console.log(`\nEXTERNAL_PROVIDER_DEGRADED cases: ${degraded}`);
if (failures > 0) process.exit(1);
