import { NextResponse } from 'next/server';

const googleEndpoint = 'https://www.googleapis.com/books/v1/volumes';
const openLibrarySearchEndpoint = 'https://openlibrary.org/search.json';
const openLibraryWorksEndpoint = 'https://openlibrary.org';
const crossrefEndpoint = 'https://api.crossref.org/works';
const cache = new Map();
const cacheTtl = 1000 * 60 * 15;
const providerTimeoutMs = 3600;
const routeStartedHeader = 'x-liquid-search-ms';

const searchProfiles = {
  fast: {
    googlePages: [0],
    openLibraryLimit: 40,
    openLibraryOffsets: [0],
    openLibraryEditionWorks: 2,
    crossrefRows: 0,
    resultLimit: 12,
    maxProviderCalls: 8,
  },
  deep: {
    googlePages: [0, 40, 80],
    openLibraryLimit: 60,
    openLibraryOffsets: [0, 60],
    openLibraryEditionWorks: 5,
    crossrefRows: 12,
    resultLimit: 30,
    maxProviderCalls: 16,
  },
};

const localizedTitleAliases = [
  {
    triggers: ['saftirik', 'diary of a wimpy kid', 'gregin gunlugu'],
    variants: [
      'Saftirik',
      "Saftirik Greg'in Günlüğü",
      'Saftirik Gregin Gunlugu',
      'Diary of a Wimpy Kid',
      'Jeff Kinney Saftirik',
      'Jeff Kinney Gregin Gunlugu',
      'Greg Heffley',
    ],
    localSeries: 'Saftirik',
    originalSeries: 'Diary of a Wimpy Kid',
    author: 'Jeff Kinney',
  },
  {
    triggers: ['sefiller', 'les miserables'],
    variants: ['Sefiller', 'Les Miserables', 'Victor Hugo Sefiller'],
    author: 'Victor Hugo',
  },
  {
    triggers: ['seker portakali', 'şeker portakalı', 'meu pe de laranja lima'],
    variants: ['Şeker Portakalı', 'Seker Portakali', 'Meu Pé de Laranja Lima', 'Jose Mauro de Vasconcelos'],
    author: 'Jose Mauro de Vasconcelos',
  },
  {
    triggers: ['kurk mantolu madonna', 'kürk mantolu madonna'],
    variants: ['Kürk Mantolu Madonna', 'Kurk Mantolu Madonna', 'Sabahattin Ali Kürk Mantolu Madonna'],
    author: 'Sabahattin Ali',
  },
  {
    triggers: ['tutunamayanlar'],
    variants: ['Tutunamayanlar', 'Oğuz Atay Tutunamayanlar', 'Oguz Atay Tutunamayanlar'],
    author: 'Oğuz Atay',
  },
];

export async function GET(request) {
  const routeStarted = Date.now();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim();
  const title = searchParams.get('title')?.trim();
  const author = searchParams.get('author')?.trim();
  const isbn = searchParams.get('isbn')?.trim();
  const coverOnly = searchParams.get('coverOnly') === '1';
  const mode = searchParams.get('mode') === 'deep' ? 'deep' : 'fast';
  const diagnosticsEnabled = searchParams.get('debug') === '1';
  const searchInput = title || query;

  if ((!searchInput || searchInput.length < 3) && !isbn) {
    return NextResponse.json({ results: [], diagnostics: emptyDiagnostics(mode) });
  }

  const cacheKey = normalize([mode, coverOnly ? 'cover' : 'book', searchInput, author, isbn].filter(Boolean).join('|'));
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < cacheTtl) {
    return jsonWithTiming({ ...cached.payload, cached: true }, routeStarted);
  }

  try {
    const context = buildSearchContext({ query: searchInput, title, author, isbn, coverOnly, mode });
    const rawGroups = await fetchProviderRecords(context);
    const rawRecords = rawGroups.flatMap((group) => group.records);
    const aggregated = aggregateEditions(rawRecords, context);
    const ranked = rankEditions(aggregated, context);
    const results = ranked
      .filter((book) => !coverOnly || book.cover_url)
      .slice(0, coverOnly ? 8 : searchProfiles[mode].resultLimit)
      .map(toClientBook);
    const diagnostics = buildDiagnostics({ mode, context, rawGroups, rawRecords, aggregated, ranked, startedAt: routeStarted });
    const payload = { results, diagnostics: diagnosticsEnabled ? diagnostics : publicDiagnostics(diagnostics) };
    cache.set(cacheKey, { createdAt: Date.now(), payload });

    return jsonWithTiming(payload, routeStarted);
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Book search failed' }, { status: 500 });
  }
}

function jsonWithTiming(payload, startedAt) {
  const response = NextResponse.json(payload);
  response.headers.set(routeStartedHeader, String(Date.now() - startedAt));
  return response;
}

function buildSearchContext({ query, title, author, isbn, coverOnly, mode }) {
  const baseTitle = title || query || '';
  const alias = localizedAliasFor(baseTitle);
  const variants = queryVariantsFromCandidates([
    isbn,
    baseTitle,
    author ? `${baseTitle} ${author}` : '',
    author ? `${author} ${baseTitle}` : '',
    ...(alias?.variants || []),
    alias?.author ? `${alias.author} ${baseTitle}` : '',
    ...authorQueryVariants(`${baseTitle} ${author || ''}`),
  ]).slice(0, mode === 'deep' ? 10 : 5);

  return {
    query: baseTitle,
    title: title || baseTitle,
    author: author || alias?.author || '',
    isbn: isbn?.replace(/[^0-9Xx]/g, '') || '',
    coverOnly,
    mode,
    alias,
    variants,
    wantsTurkishEdition: looksTurkish([baseTitle, author].filter(Boolean).join(' ')),
  };
}

async function fetchProviderRecords(context) {
  const profile = searchProfiles[context.mode];
  const tasks = [];

  if (context.isbn) {
    tasks.push(providerTask('openLibraryIsbn', () => searchOpenLibraryByIsbn(context.isbn, context)));
    tasks.push(providerTask('googleIsbn', () => searchGoogleBooks(`isbn:${context.isbn}`, context, { page: 0, focused: true })));
  }

  if (profile.crossrefRows > 0) {
    tasks.push(providerTask('crossref', () => searchCrossref(context)));
  }

  context.variants.forEach((variant, variantIndex) => {
    const focused = variantIndex <= 1;
    profile.googlePages.forEach((page) => {
      if (context.mode === 'fast' && !focused && page > 0) return;
      tasks.push(providerTask(`google:${variant}:${page}`, () => searchGoogleBooks(variant, context, { page, focused })));
    });
    profile.openLibraryOffsets.forEach((offset) => {
      if (context.mode === 'fast' && !focused && offset > 0) return;
      tasks.push(
        providerTask(`openLibrary:${variant}:${offset}`, () =>
          searchOpenLibrary(variant, context, { limit: profile.openLibraryLimit, offset, focused }),
        ),
      );
    });
  });

  const settled = await Promise.allSettled(tasks.slice(0, profile.maxProviderCalls).map((task) => task.run()));
  const groups = settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    return { provider: tasks[index]?.provider || 'unknown', records: [], error: result.reason?.message || 'Provider failed' };
  });

  if (context.mode === 'deep') {
    const openLibraryGroups = groups.filter((group) => group.provider === 'Open Library');
    const workKeys = uniqueValues(
      openLibraryGroups
        .flatMap((group) => group.records)
        .map((record) => record.workKey)
        .filter(Boolean),
    ).slice(0, profile.openLibraryEditionWorks);
    const editionGroups = await Promise.allSettled(workKeys.map((workKey) => fetchOpenLibraryEditions(workKey, context)));
    groups.push(
      ...editionGroups.map((result) =>
        result.status === 'fulfilled'
          ? result.value
          : { provider: 'Open Library Editions', records: [], error: result.reason?.message || 'Edition expansion failed' },
      ),
    );
  }

  return groups;
}

function providerTask(id, run) {
  return {
    id,
    provider: id.split(':')[0].replace(/google.*/, 'Google Books').replace(/openLibrary.*/, 'Open Library').replace('crossref', 'Crossref'),
    run,
  };
}

async function searchGoogleBooks(query, context, { page = 0, focused = false } = {}) {
  const q = focused && context.title ? `intitle:${query}` : query;
  const params = new URLSearchParams({
    q,
    maxResults: '40',
    startIndex: String(page),
    printType: 'books',
    orderBy: 'relevance',
    country: context.wantsTurkishEdition ? 'TR' : 'US',
  });
  if (context.wantsTurkishEdition) params.set('langRestrict', 'tr');

  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${googleEndpoint}?${params}`);
  if (!response.ok) return providerResult('Google Books', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.items || []).map((volume, index) => normalizeGoogleBook(volume, { context, query, page, index }));
  return providerResult('Google Books', records, startedAt, response.status, data.totalItems);
}

async function searchOpenLibrary(query, context, { limit = 40, offset = 0, focused = false } = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    lang: context.wantsTurkishEdition ? 'tr' : 'en',
    fields:
      'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject,edition_count,edition_key,publish_year,publish_date',
  });
  params.set(focused ? 'title' : 'q', query);

  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${openLibrarySearchEndpoint}?${params}`);
  if (!response.ok) return providerResult('Open Library', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.docs || []).map((book, index) => normalizeOpenLibrarySearchBook(book, { context, query, offset, index }));
  return providerResult('Open Library', records, startedAt, response.status, data.numFound || data.num_found);
}

async function searchOpenLibraryByIsbn(isbn, context) {
  const params = new URLSearchParams({
    isbn,
    limit: '20',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject,edition_count,edition_key,publish_year,publish_date',
  });
  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${openLibrarySearchEndpoint}?${params}`);
  if (!response.ok) return providerResult('Open Library', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.docs || []).map((book, index) => normalizeOpenLibrarySearchBook(book, { context, query: isbn, offset: 0, index }));
  return providerResult('Open Library', records, startedAt, response.status, data.numFound || data.num_found);
}

async function fetchOpenLibraryEditions(workKey, context) {
  const params = new URLSearchParams({
    limit: '50',
    offset: '0',
  });
  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${openLibraryWorksEndpoint}${workKey}/editions.json?${params}`);
  if (!response.ok) return providerResult('Open Library Editions', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.entries || []).map((edition, index) => normalizeOpenLibraryEdition(edition, { context, workKey, index }));
  return providerResult('Open Library Editions', records, startedAt, response.status, data.size);
}

async function searchCrossref(context) {
  const params = new URLSearchParams({
    rows: String(searchProfiles[context.mode].crossrefRows),
    select: 'DOI,title,author,publisher,published-print,published-online,ISBN,ISSN,type,container-title',
    filter: 'type:book,type:monograph,type:edited-book,type:book-chapter',
    'query.bibliographic': [context.title, context.author].filter(Boolean).join(' '),
  });
  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${crossrefEndpoint}?${params}`, {
    'User-Agent': 'LiquidBookshelf/1.0 (https://liquid-bookshelf.vercel.app)',
  });
  if (!response.ok) return providerResult('Crossref', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.message?.items || []).map((item, index) => normalizeCrossrefBook(item, { context, index }));
  return providerResult('Crossref', records, startedAt, response.status, data.message?.['total-results']);
}

function providerResult(provider, records, startedAt, status = 200, totalAvailable = null) {
  return { provider, records: records.filter(Boolean), elapsedMs: Date.now() - startedAt, status, totalAvailable };
}

function normalizeGoogleBook(volume, { context, query, page, index }) {
  const info = volume.volumeInfo || {};
  const isbn = firstIsbn(info.industryIdentifiers);
  const publisher = cleanPublisherName(info.publisher || '');
  const year = yearFromDate(info.publishedDate);
  const cover = [
    info.imageLinks?.extraLarge,
    info.imageLinks?.large,
    info.imageLinks?.medium,
    info.imageLinks?.thumbnail,
    info.imageLinks?.smallThumbnail,
  ].find(Boolean);

  return editionRecord({
    id: `google-${volume.id}`,
    source: 'Google Books',
    providerRank: page + index,
    title: cleanTitle(info.title || ''),
    author: bestAuthorName(info.authors || [], query || context.query),
    authorOriginal: (info.authors || []).join(', '),
    coverUrl: cover?.replace('http://', 'https://') || '',
    language: info.language || '',
    publisher,
    year,
    isbn,
    categories: info.categories || [],
    series: seriesInfo(info.title || '', info.subtitle || '', context.query),
    workKey: '',
  });
}

function normalizeOpenLibrarySearchBook(book, { context, query, offset, index }) {
  const isbn = Array.isArray(book.isbn) ? preferIsbn(book.isbn) : '';
  const language = bestLanguage(book.language, context.query);
  const publisher = bestPublisher(book.publisher, context.query);
  const year = bestYear(book.publish_year, book.publish_date, book.first_publish_year);
  const editionKey = Array.isArray(book.edition_key) ? book.edition_key[0] : '';
  const coverUrl = coverUrlFromOpenLibrary({ coverId: book.cover_i, isbn, olid: editionKey });

  return editionRecord({
    id: `openlibrary-${book.key}-${isbn || editionKey || book.cover_i || year || index}`,
    source: 'Open Library',
    providerRank: offset + index,
    title: cleanTitle(book.title || ''),
    author: bestAuthorName(book.author_name || [], query || context.query),
    authorOriginal: (book.author_name || []).join(', '),
    coverUrl,
    language,
    publisher,
    year,
    isbn,
    categories: book.subject || [],
    series: seriesInfo(book.title || '', (book.subject || []).join(' '), context.query),
    workKey: book.key || '',
    editionKey,
  });
}

function normalizeOpenLibraryEdition(edition, { context, workKey, index }) {
  const publishers = (edition.publishers || []).map((publisher) => publisher?.name || publisher).filter(Boolean);
  const publishDate = edition.publish_date || '';
  const isbn = preferIsbn([...(edition.isbn_13 || []), ...(edition.isbn_10 || [])]);
  const languageKeys = (edition.languages || []).map((language) => language.key?.split('/').pop() || language).filter(Boolean);
  const coverId = Array.isArray(edition.covers) ? edition.covers[0] : '';
  const title = edition.title || edition.full_title || '';

  return editionRecord({
    id: `openlibrary-edition-${edition.key || workKey}-${isbn || index}`,
    source: 'Open Library Editions',
    providerRank: index,
    title: cleanTitle(title),
    author: context.author,
    authorOriginal: context.author,
    coverUrl: coverUrlFromOpenLibrary({ coverId, isbn, olid: edition.key?.split('/').pop() }),
    language: bestLanguage(languageKeys, context.query),
    publisher: bestPublisher(publishers, context.query),
    year: yearFromDate(publishDate),
    isbn,
    categories: edition.subjects || [],
    series: seriesInfo(title, (edition.subjects || []).join(' '), context.query),
    workKey,
    editionKey: edition.key,
  });
}

function normalizeCrossrefBook(item, { context, index }) {
  const title = Array.isArray(item.title) ? item.title[0] : item.title;
  const author = (item.author || [])
    .map((person) => [person.given, person.family].filter(Boolean).join(' '))
    .filter(Boolean);
  const year = item['published-print']?.['date-parts']?.[0]?.[0] || item['published-online']?.['date-parts']?.[0]?.[0] || '';
  const isbn = Array.isArray(item.ISBN) ? preferIsbn(item.ISBN) : '';
  return editionRecord({
    id: `crossref-${item.DOI || isbn || index}`,
    source: 'Crossref',
    providerRank: index + 20,
    title: cleanTitle(title || ''),
    author: bestAuthorName(author, context.query),
    authorOriginal: author.join(', '),
    coverUrl: '',
    language: '',
    publisher: cleanPublisherName(item.publisher || ''),
    year: String(year || ''),
    isbn,
    categories: [item.type, ...(item['container-title'] || [])],
    series: '',
    workKey: '',
  });
}

function editionRecord({ id, source, providerRank, title, author, authorOriginal, coverUrl, language, publisher, year, isbn, categories, series, workKey, editionKey }) {
  if (!title) return null;
  return {
    id,
    source,
    providerRank: providerRank || 0,
    title,
    author: author || '',
    authorOriginal: authorOriginal || author || '',
    coverUrl: coverUrl || '',
    language: language || '',
    publisher: publisher || '',
    year: /^\d{4}$/.test(String(year || '')) ? String(year) : '',
    isbn: isbn || '',
    categories: categories || [],
    series: series || '',
    workKey: workKey || '',
    editionKey: editionKey || '',
  };
}

function aggregateEditions(records, context) {
  const groups = new Map();
  records.forEach((record) => {
    const key = editionIdentity(record);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, { ...record, sources: [record.source], rawCount: 1 });
      return;
    }

    existing.sources = uniqueValues([...existing.sources, record.source]);
    existing.rawCount += 1;
    existing.coverUrl ||= record.coverUrl;
    existing.isbn ||= record.isbn;
    existing.publisher ||= record.publisher;
    existing.year ||= record.year;
    existing.language = bestLanguage([existing.language, record.language], context.query);
    existing.series ||= record.series;
    existing.categories = uniqueValues([...(existing.categories || []), ...(record.categories || [])]);
    existing.providerRank = Math.min(existing.providerRank, record.providerRank);
    if (scoreTitleSpecificity(record.title, context) < scoreTitleSpecificity(existing.title, context)) existing.title = record.title;
    if (record.author && (!existing.author || record.author.length > existing.author.length)) existing.author = record.author;
  });
  return [...groups.values()];
}

function editionIdentity(record) {
  if (record.isbn) return `isbn:${normalize(record.isbn)}`;
  const title = normalize(record.title);
  const author = normalize(record.author);
  const publisher = normalizePublisher(record.publisher);
  const year = record.year || '';
  const editionKey = normalize(record.editionKey);
  if (editionKey) return `olid:${editionKey}`;
  return `edition:${title}|${author}|${publisher}|${year}|${normalize(record.coverUrl)}`;
}

function rankEditions(editions, context) {
  return editions
    .map((edition) => ({ ...edition, score: scoreEdition(edition, context) }))
    .sort((a, b) => a.score - b.score);
}

function scoreEdition(book, context) {
  const normalizedQuery = normalize(context.query);
  const wantedTitle = normalize(context.title || context.query);
  const wantedAuthor = normalize(context.author || '');
  const normalizedTitle = normalize(book.title);
  const normalizedAuthor = normalize(book.author);
  const normalizedPublisher = normalize(book.publisher);
  let score = book.providerRank * 0.08;

  if (context.isbn && normalize(book.isbn).includes(normalize(context.isbn))) score -= 120;
  if (normalizedTitle === wantedTitle) score -= 110;
  else if (normalizedTitle.startsWith(`${wantedTitle} `) || normalizedTitle.startsWith(wantedTitle)) score -= 76;
  else if (normalizedTitle.includes(wantedTitle)) score -= 38;
  else if (allImportantWordsMatch(wantedTitle, normalizedTitle)) score -= 24;
  else score += 35;

  const queryWords = importantWords(normalizedQuery);
  score -= queryWords.filter((word) => normalizedTitle.includes(word)).length * 6;
  score -= queryWords.filter((word) => normalizedAuthor.includes(word)).length * 5;
  score -= queryWords.filter((word) => normalizedPublisher.includes(word)).length * 3;

  if (wantedAuthor) {
    if (normalizedAuthor === wantedAuthor) score -= 45;
    else if (normalizedAuthor.includes(wantedAuthor) || wantedAuthor.includes(normalizedAuthor)) score -= 28;
    else score += 12;
  }

  if (context.alias) {
    if (context.alias.variants.some((variant) => normalizedTitle.includes(normalize(variant)))) score -= 34;
    if (context.alias.author && normalizedAuthor.includes(normalize(context.alias.author))) score -= 24;
    if (context.alias.author && normalizedTitle.includes(normalize(context.alias.localSeries || context.query)) && !normalizedAuthor.includes(normalize(context.alias.author))) {
      score += 85;
    }
    if (context.alias.localSeries && normalizedTitle.includes(normalize(context.alias.localSeries))) score -= 28;
  }

  if (book.coverUrl) score -= context.coverOnly ? 30 : 10;
  if (book.isbn) score -= 6;
  if (book.publisher) score -= 5;
  if (book.year) score -= 3;
  if (book.series) score -= 3;
  score -= Math.min(book.sources.length, 3) * 4;

  if (context.wantsTurkishEdition) {
    if (isTurkishLanguage(book.language)) score -= 22;
    if (isLikelyTurkishPublisher(book.publisher)) score -= 16;
    if (containsTurkishChars(book.title)) score -= 8;
    if (isEnglishLanguage(book.language) && !isLikelyTurkishPublisher(book.publisher)) score += 14;
  }

  if (looksLikeSet(book.title)) score += shouldPreferIndividual(context.query) ? 90 : 12;
  if (hasVolumeSignal(wantedTitle) && volumeSignal(normalizedTitle) === volumeSignal(wantedTitle)) score -= 16;
  if (!hasVolumeSignal(wantedTitle) && hasVolumeSignal(normalizedTitle)) score -= 4;
  if (hasLatinLetters(context.query) && hasMostlyNonLatin(book.title)) score += 18;
  if (isDostoevskyText(`${context.query} ${book.author}`)) score -= 18;

  return score;
}

function toClientBook(book) {
  return {
    id: `${book.source}-${book.id}`,
    source: book.sources.join(', '),
    title: book.title,
    author: book.author,
    author_original: book.authorOriginal,
    cover_url: book.coverUrl,
    language: book.language,
    languageLabel: languageLabel(book.language),
    publisher: book.publisher,
    year: book.year,
    isbn: book.isbn,
    series: book.series,
    metadataTags: metadataTags({
      year: book.year,
      language: book.language,
      categories: book.categories,
      publisher: book.publisher,
      isbn: book.isbn,
      series: book.series,
    }),
    score: Math.round(book.score * 100) / 100,
  };
}

function buildDiagnostics({ mode, context, rawGroups, rawRecords, aggregated, ranked, startedAt }) {
  const top = ranked.slice(0, 10);
  return {
    mode,
    elapsedMs: Date.now() - startedAt,
    query: context.query,
    providers: rawGroups
      .filter((group) => group.records.length > 0)
      .map((group) => ({
        provider: group.provider,
        records: group.records.length,
        totalAvailable: group.totalAvailable,
        elapsedMs: group.elapsedMs,
        status: group.status,
      })),
    providerCount: uniqueValues(rawGroups.filter((group) => group.records.length > 0).map((group) => group.provider)).length,
    rawRecords: rawRecords.length,
    dedupedEditions: aggregated.length,
    turkishEditions: aggregated.filter((book) => isTurkishLanguage(book.language) || isLikelyTurkishPublisher(book.publisher) || containsTurkishChars(book.title)).length,
    uniquePublishers: uniqueValues(aggregated.map((book) => cleanPublisherName(book.publisher)).filter(Boolean)).length,
    top10: top.map((book) => ({
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      year: book.year,
      isbn: book.isbn,
      language: book.language,
      source: book.sources.join(', '),
      score: Math.round(book.score * 100) / 100,
    })),
  };
}

function publicDiagnostics(diagnostics) {
  return {
    mode: diagnostics.mode,
    elapsedMs: diagnostics.elapsedMs,
    rawRecords: diagnostics.rawRecords,
    providerCount: diagnostics.providerCount,
    dedupedEditions: diagnostics.dedupedEditions,
    turkishEditions: diagnostics.turkishEditions,
    uniquePublishers: diagnostics.uniquePublishers,
  };
}

function emptyDiagnostics(mode) {
  return { mode, elapsedMs: 0, rawRecords: 0, providerCount: 0, dedupedEditions: 0, turkishEditions: 0, uniquePublishers: 0 };
}

async function fetchWithTimeout(url, headers = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), providerTimeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers,
      next: { revalidate: 3600 },
    });
  } catch {
    return { ok: false, status: 0, json: async () => ({}) };
  } finally {
    clearTimeout(timeout);
  }
}

function firstIsbn(identifiers = []) {
  return identifiers.find((item) => item.type === 'ISBN_13')?.identifier || identifiers[0]?.identifier || '';
}

function preferIsbn(isbns = []) {
  return isbns.find((isbn) => String(isbn).replace(/[^0-9Xx]/g, '').length === 13) || isbns[0] || '';
}

function coverUrlFromOpenLibrary({ coverId, isbn, olid }) {
  if (coverId) return `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`;
  if (isbn) return `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
  if (olid) return `https://covers.openlibrary.org/b/olid/${olid}-L.jpg?default=false`;
  return '';
}

function queryVariantsFromCandidates(candidates) {
  const seen = new Set();
  const variants = [];
  candidates
    .map((candidate) => String(candidate || '').trim())
    .filter(Boolean)
    .forEach((candidate) => {
      uniqueQueryVariants(candidate).forEach((variant) => {
        const key = normalize(variant);
        if (!key || seen.has(key)) return;
        seen.add(key);
        variants.push(variant);
      });
    });
  return variants;
}

function uniqueQueryVariants(query) {
  const normalized = normalize(query);
  const lower = query.toLocaleLowerCase('tr').trim();
  const alias = localizedAliasFor(query);
  const variants = [query, lower, normalized, ...(alias?.variants || []), ...authorQueryVariants(query)];
  if (looksTurkish(query)) {
    variants.push(`${query} Türkçe`, `${normalized} yayinlari`, `${normalized} yayinevi`);
  }
  return uniqueValues(variants.map((variant) => variant.trim()).filter(Boolean)).slice(0, 12);
}

function metadataTags({ year, language, categories = [], publisher = '', isbn = '', series = '' }) {
  const tags = [];
  if (/^\d{4}$/.test(year || '')) tags.push(year);
  const label = languageLabel(language);
  if (label) tags.push(label);
  tags.push(...cleanCategories(categories));
  const cleanPublisher = cleanPublisherName(publisher);
  if (cleanPublisher) tags.push(cleanPublisher);
  if (isbn) tags.push(isbn);
  if (series) tags.push(series);
  return uniqueValues(tags).slice(0, 10);
}

function cleanCategories(categories = []) {
  const values = Array.isArray(categories) ? categories : [categories];
  const allowed = new Map([
    ['fiction', 'Fiction'],
    ['novel', 'Novel'],
    ['literature', 'Literature'],
    ['classic', 'Classic'],
    ['classics', 'Classic'],
    ['fantasy', 'Fantasy'],
    ['science fiction', 'Science Fiction'],
    ['sci fi', 'Science Fiction'],
    ['dystopian', 'Dystopian'],
    ['romance', 'Romance'],
    ['mystery', 'Mystery'],
    ['thriller', 'Thriller'],
    ['history', 'History'],
    ['biography', 'Biography'],
    ['poetry', 'Poetry'],
    ['drama', 'Drama'],
    ['horror', 'Horror'],
    ['young adult', 'Young Adult'],
    ['children', 'Children'],
    ['comics', 'Comics'],
    ['graphic novel', 'Graphic Novel'],
    ['turkish literature', 'Turkish Literature'],
  ]);

  return values
    .flatMap((value) => String(value || '').split(/[>/,;]/))
    .map((value) => normalize(value))
    .map((value) => allowed.get(value))
    .filter(Boolean);
}

function bestLanguage(languages = [], query = '') {
  const values = (Array.isArray(languages) ? languages : [languages]).filter(Boolean).map(String);
  if (looksTurkish(query)) return values.find((language) => isTurkishLanguage(language)) || values[0] || '';
  return values.find((language) => isEnglishLanguage(language)) || values[0] || '';
}

function bestPublisher(publishers = [], query = '') {
  const unique = uniqueByNormalized((Array.isArray(publishers) ? publishers : [publishers]).map(cleanPublisherName).filter(Boolean));
  if (unique.length === 0) return '';
  if (looksTurkish(query)) return unique.find((publisher) => isLikelyTurkishPublisher(publisher)) || unique[0];
  return unique[0];
}

function cleanPublisherName(value = '') {
  const clean = String(value)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[,;:/|-]\s*(publisher|publishers|publishing|books?)\s*$/i, '')
    .replace(/\b(yayinlari|yayinevi|yayincilik|kitap|kitaplari|press|publishing|publisher|books)\b/gi, (word) => {
      const normalized = normalize(word);
      if (normalized === 'yayinlari') return 'Yayınları';
      if (normalized === 'yayinevi') return 'Yayınevi';
      if (normalized === 'yayincilik') return 'Yayıncılık';
      if (normalized === 'kitaplari') return 'Kitapları';
      return word.toLocaleLowerCase('tr');
    })
    .trim();
  const normalized = normalize(clean);
  if (normalized.length < 3 || /^\d+$/.test(normalized)) return '';
  return clean
    .split(' ')
    .slice(0, 8)
    .map((word) => {
      const lower = word.toLocaleLowerCase('tr');
      if (['ve', 'and', '&'].includes(lower)) return lower;
      return word.charAt(0).toLocaleUpperCase('tr') + word.slice(1);
    })
    .join(' ');
}

function normalizePublisher(value = '') {
  return normalize(value).replace(/\b(yayinlari|yayinevi|yayincilik|kitaplari|kitap|press|publishing|publisher|books)\b/g, '').trim();
}

function uniqueByNormalized(values) {
  const seen = new Set();
  return values.filter((value) => {
    const key = normalizePublisher(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function isLikelyTurkishPublisher(value = '') {
  const normalized = normalize(value);
  return looksTurkish(value) || /\b(yayinlari|yayinevi|yayincilik|kitap|kitaplari)\b/.test(normalized);
}

function bestAuthorName(authors = [], query = '') {
  const values = (Array.isArray(authors) ? authors : [authors]).map((author) => String(author || '').trim()).filter(Boolean);
  if (values.length === 0) return localizedAliasFor(query)?.author || '';
  const latin = values.find((author) => hasLatinLetters(author) && !hasMostlyNonLatin(author));
  if (latin) return applyPreferredAuthorAlias(latin, query);
  const alias = preferredAuthorAlias(values.join(' ') || query);
  if (alias && (looksTurkish(query) || hasLatinLetters(query))) return alias;
  return values.join(', ');
}

function authorQueryVariants(value = '') {
  if (!isDostoevskyText(value)) return [];
  return [
    value.replace(/dostoyevski/gi, 'Dostoevsky'),
    value.replace(/dostoevsky/gi, 'Dostoyevski'),
    'Fyodor Dostoyevski',
    'Fyodor Dostoevsky',
    'Fedor Dostoyevski',
  ];
}

function preferredAuthorAlias(value = '') {
  if (isDostoevskyText(value)) return 'Fyodor Dostoyevski';
  return '';
}

function applyPreferredAuthorAlias(author = '', query = '') {
  const alias = preferredAuthorAlias(`${author} ${query}`);
  if (!alias) return author;
  const normalized = normalize(author);
  if (normalized.includes('fyodor') || normalized.includes('fedor')) return alias;
  if (normalized === 'dostoevsky' || normalized === 'dostoyevski') return alias;
  return author;
}

function localizedAliasFor(value = '') {
  const normalized = normalize(value);
  return localizedTitleAliases.find((alias) => alias.triggers.some((trigger) => normalized.includes(normalize(trigger))));
}

function normalize(value = '') {
  return String(value)
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function looksTurkish(value = '') {
  const normalized = normalize(value);
  return (
    containsTurkishChars(value) ||
    ['sefiller', 'tutunamayanlar', 'kurk', 'mantolu', 'madonna', 'seker', 'portakali', 'saftirik', 'gregin', 'yayinlari', 'yayinevi'].some(
      (word) => normalized.includes(word),
    ) ||
    isDostoevskyText(value)
  );
}

function containsTurkishChars(value = '') {
  return /[çğıöşüÇĞİÖŞÜ]/.test(value);
}

function isTurkishLanguage(language = '') {
  return ['tr', 'tur', 'turkish'].includes(String(language).toLowerCase());
}

function isEnglishLanguage(language = '') {
  return ['en', 'eng', 'english'].includes(String(language).toLowerCase());
}

function languageLabel(language = '') {
  if (isTurkishLanguage(language)) return 'Turkish';
  if (isEnglishLanguage(language)) return 'English';
  return language;
}

function seriesInfo(title = '', subtitle = '', query = '') {
  const haystack = `${title} ${subtitle}`;
  const volume = haystack.match(/(?:#|no\.?|cilt|kitap|volume|vol\.?|günlüğü)\s*(\d+)/i)?.[1] || title.match(/\b(\d{1,2})\b/)?.[1] || '';
  const alias = localizedAliasFor(`${title} ${query}`);
  if (alias?.localSeries && normalize(title).includes(normalize(alias.localSeries))) {
    return volume ? `${alias.localSeries} #${volume}` : alias.localSeries;
  }
  if (alias?.originalSeries && normalize(title).includes(normalize(alias.originalSeries))) {
    return volume ? `${alias.originalSeries} #${volume}` : alias.originalSeries;
  }
  return volume ? `Volume #${volume}` : '';
}

function cleanTitle(title = '') {
  return title.replace(/\s+/g, ' ').trim();
}

function bestYear(years = [], dates = [], fallback = '') {
  const candidates = [
    ...(Array.isArray(dates) ? dates : [dates]),
    ...(Array.isArray(years) ? years : [years]),
    fallback,
  ];
  return candidates.map(yearFromDate).find(Boolean) || '';
}

function yearFromDate(value = '') {
  return String(value || '').match(/\b(1[5-9]\d{2}|20\d{2})\b/)?.[1] || '';
}

function hasVolumeSignal(value = '') {
  return /\b(\d+|i{1,4}|v|cilt|volume|vol|kitap|gunlugu|günlüğü)\b/.test(normalize(value));
}

function volumeSignal(value = '') {
  return normalize(value).match(/\b(\d+|i{1,4}|v|cilt\s*\d+|volume\s*\d+|vol\s*\d+|kitap\s*\d+)\b/)?.[0] || '';
}

function looksLikeSet(value = '') {
  return /\b(set|box set|collection|complete|series|bundle|takim|seti|koleksiyon|tum seri|butun seri|kutulu)\b/.test(normalize(value));
}

function shouldPreferIndividual(query = '') {
  return !looksLikeSet(query);
}

function importantWords(value = '') {
  return value.split(' ').filter((word) => word.length > 2 && !['the', 'and', 'ile', 'bir'].includes(word));
}

function allImportantWordsMatch(query, title) {
  const words = importantWords(query);
  return words.length > 0 && words.every((word) => title.includes(word));
}

function scoreTitleSpecificity(title, context) {
  const normalizedTitle = normalize(title);
  const wantedTitle = normalize(context.title || context.query);
  if (normalizedTitle === wantedTitle) return 0;
  if (normalizedTitle.startsWith(wantedTitle)) return 1;
  if (normalizedTitle.includes(wantedTitle)) return 2;
  return 3;
}

function isDostoevskyText(value = '') {
  const normalized = normalize(value);
  return (
    normalized.includes('dostoevsky') ||
    normalized.includes('dostoyevski') ||
    normalized.includes('dostoyevsky') ||
    normalized.includes('dostoevski') ||
    normalized.includes('dostoyevskiy')
  );
}

function hasLatinLetters(value = '') {
  return /[a-zA-Z]/.test(value);
}

function hasMostlyNonLatin(value = '') {
  const compact = value.replace(/\s/g, '');
  if (!compact) return false;
  const nonLatin = compact.replace(/[a-zA-Z0-9.,'-]/g, '').length;
  return nonLatin / compact.length > 0.35;
}
