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
];

const mustHave = new Map([
  ['Saftirik|tr', (rows) => rows.some((book) => /saftirik/i.test(book.displayTitle || book.title) && /Jeff Kinney/i.test(book.displayAuthor || book.author || ''))],
  ['The Witcher|tr', (rows) => rows.some((book) => /Sapkowski/i.test(book.displayAuthor || book.author || '') && /Son Dilek|Kader|Elflerin|Nefret|Ate/i.test(book.displayTitle || book.title || ''))],
  ['Metro 2033|tr', (rows) => rows.some((book) => /Metro 2033/i.test(book.displayTitle || book.title || '') && /Glukhovsky/i.test(book.displayAuthor || book.author || ''))],
]);

let failures = 0;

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
    const assertion = mustHave.get(key);
    if (assertion && !assertion(rows)) {
      failures += 1;
      console.error(`FAIL ${key}: expected representative result missing`);
    }
    console.log(`\n${query} / ${language} / ${elapsedMs}ms`);
    console.log(`raw=${payload.diagnostics?.rawRecords ?? '-'} editions=${payload.diagnostics?.dedupedEditions ?? '-'} TR=${payload.diagnostics?.languageCounts?.turkish ?? 0} EN=${payload.diagnostics?.languageCounts?.english ?? 0} DE=${payload.diagnostics?.languageCounts?.german ?? 0} ALL=${payload.diagnostics?.languageCounts?.all ?? 0} covers=${payload.coverCandidates?.length ?? 0}`);
    rows.slice(0, 10).forEach((book, index) => {
      console.log(`${index + 1}. ${book.displayTitle || book.title} | ${book.displayAuthor || book.author} | ${book.displayLanguage || book.language || '-'} | ${book.displayPublisher || book.publisher || '-'} | ${book.year || '-'} | ${book.isbn || '-'} | ${book.source || '-'}`);
    });
  }
}

if (failures > 0) process.exit(1);
