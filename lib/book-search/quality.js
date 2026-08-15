const liveExpectations = new Map([
  ['Saftirik|tr', (book) => /saftirik|diary of a wimpy kid|gregs tagebuch/i.test(bookTitle(book)) && /jeff kinney|kinney/i.test(bookAuthor(book))],
  ['The Witcher|tr', (book) => /witcher|son dilek|kader|elflerin|nefret|ateş|gölün|kırlangıç|hexer|letzte wunsch/i.test(bookTitle(book)) && /sapkowski/i.test(bookAuthor(book))],
  ['Metro 2033|tr', (book) => /metro 2033|metro 2034|metro 2035/i.test(bookTitle(book)) && /glukhovsky/i.test(bookAuthor(book))],
]);

export function classifyLiveSearch({ query, language, rows = [], diagnostics = {} }) {
  const expectation = liveExpectations.get(`${query}|${language}`);
  if (!expectation) return 'PASS';
  if (rows.some(expectation)) return 'PASS';

  const fallbackEvidence = [
    ...rows,
    ...(Array.isArray(diagnostics.top15) ? diagnostics.top15 : []),
  ];
  const providerDegraded = Array.isArray(diagnostics.providers)
    && diagnostics.providers.some((provider) => provider.failed);
  if (providerDegraded && fallbackEvidence.some(expectation)) return 'EXTERNAL_PROVIDER_DEGRADED';
  return 'FAIL';
}

function bookTitle(book = {}) {
  return book.displayTitle || book.title || '';
}

function bookAuthor(book = {}) {
  return book.displayAuthor || book.author || '';
}
