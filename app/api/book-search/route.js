import { NextResponse } from 'next/server';

const googleEndpoint = 'https://www.googleapis.com/books/v1/volumes';
const openLibraryEndpoint = 'https://openlibrary.org/search.json';
const kitapyurduSearchEndpoint = 'https://www.kitapyurdu.com/index.php';
const cache = new Map();
const cacheVersion = 'edition-identity-covers-v1';
const cacheTtl = 1000 * 60 * 20;
const providerTimeoutMs = 3200;
const kitapyurduTimeoutMs = 4200;

const searchProfiles = {
  fast: {
    googleMaxResults: 12,
    googlePages: [0],
    openLibraryTitleLimit: 24,
    openLibraryKeywordLimit: 18,
    kitapyurduQueries: 2,
    kitapyurduProducts: 14,
    resultLimit: 15,
  },
  deep: {
    googleMaxResults: 20,
    googlePages: [0, 20, 40],
    openLibraryTitleLimit: 24,
    openLibraryKeywordLimit: 18,
    kitapyurduQueries: 5,
    kitapyurduProducts: 22,
    resultLimit: 30,
  },
};

const seriesIntents = [
  {
    id: 'saftirik',
    triggers: ['saftirik', 'diary of a wimpy kid', 'gregin gunlugu', "greg'in gunlugu"],
    localSeries: 'Saftirik',
    originalSeries: 'Diary of a Wimpy Kid',
    author: 'Jeff Kinney',
    publishers: ['Epsilon', 'Epsilon Yayınevi', 'EPSİLON YAYINEVİ'],
    variants: [
      'Saftirik',
      "Saftirik Greg'in Günlüğü",
      'Saftirik Gregin Gunlugu',
      'Diary of a Wimpy Kid',
      'Jeff Kinney Saftirik',
      "Jeff Kinney Saftirik Greg'in Günlüğü",
      'Jeff Kinney Diary of a Wimpy Kid',
      'Saftirik Epsilon',
      'Jeff Kinney Saftirik Epsilon',
    ],
    kitapyurduQueries: [
      'Jeff Kinney Saftirik Epsilon',
      "Saftirik Greg'in Günlüğü Jeff Kinney",
      'Saftirik Gregin Gunlugu Epsilon',
      'Diary of a Wimpy Kid Jeff Kinney',
    ],
  },
  {
    id: 'metro',
    triggers: ['metro 2033', 'metro2033', 'metro 2034', 'metro 2035'],
    localSeries: 'Metro',
    originalSeries: 'Metro',
    author: 'Dmitry Glukhovsky',
    publishers: ['Panama', 'Panama Yayıncılık'],
    variants: [
      'Metro 2033',
      'Metro 2034',
      'Metro 2035',
      'Dmitry Glukhovsky Metro',
      'Dmitry Glukhovsky Metro 2033',
      'Dmitry Glukhovsky Metro 2034',
      'Dmitry Glukhovsky Metro 2035',
      'Metro 2033 Panama',
    ],
    kitapyurduQueries: ['Dmitry Glukhovsky Metro', 'Metro 2033 Dmitry Glukhovsky', 'Metro 2033 Panama', 'Metro 2034 Glukhovsky', 'Metro 2035 Glukhovsky'],
  },
  {
    id: 'witcher',
    triggers: ['witcher', 'wiedzmin', 'wiedźmin', 'efsuncu', 'son dilek'],
    localSeries: 'The Witcher',
    originalSeries: 'The Witcher',
    author: 'Andrzej Sapkowski',
    publishers: ['Pegasus', 'Pegasus Yayınları'],
    variants: [
      'The Witcher',
      'Witcher',
      'Wiedźmin',
      'Efsuncu',
      'Andrzej Sapkowski Witcher',
      'Andrzej Sapkowski The Witcher',
      'Andrzej Sapkowski Pegasus',
      'Son Dilek Andrzej Sapkowski',
      'Kader Kılıcı Andrzej Sapkowski',
      'Elflerin Kanı Andrzej Sapkowski',
      'Nefret Çağı Andrzej Sapkowski',
      'Ateşle İmtihan Andrzej Sapkowski',
      'Kırlangıç Kulesi Andrzej Sapkowski',
      'Gölün Hanımı Andrzej Sapkowski',
      'Fırtına Mevsimi Andrzej Sapkowski',
    ],
    kitapyurduQueries: [
      'Andrzej Sapkowski Witcher Pegasus',
      'Andrzej Sapkowski Efsuncu',
      'Andrzej Sapkowski Son Dilek',
      'Andrzej Sapkowski Kader Kılıcı',
      'Andrzej Sapkowski Elflerin Kanı',
    ],
    orderedTitles: [
      'Son Dilek',
      'Kader Kılıcı',
      'Elflerin Kanı',
      'Nefret Çağı',
      'Ateşle İmtihan',
      'Kırlangıç Kulesi',
      'Gölün Hanımı',
      'Fırtına Mevsimi',
    ],
  },
  {
    id: 'sefiller',
    triggers: ['sefiller', 'les miserables'],
    author: 'Victor Hugo',
    variants: ['Sefiller', 'Les Miserables', 'Victor Hugo Sefiller'],
  },
  {
    id: 'seker-portakali',
    triggers: ['seker portakali', 'şeker portakalı', 'meu pe de laranja lima'],
    author: 'Jose Mauro de Vasconcelos',
    variants: ['Şeker Portakalı', 'Seker Portakali', 'Meu Pé de Laranja Lima', 'Jose Mauro de Vasconcelos'],
  },
  {
    id: 'kurk-mantolu-madonna',
    triggers: ['kurk mantolu madonna', 'kürk mantolu madonna'],
    author: 'Sabahattin Ali',
    variants: ['Kürk Mantolu Madonna', 'Kurk Mantolu Madonna', 'Sabahattin Ali Kürk Mantolu Madonna'],
  },
  {
    id: 'tutunamayanlar',
    triggers: ['tutunamayanlar'],
    author: 'Oğuz Atay',
    variants: ['Tutunamayanlar', 'Oğuz Atay Tutunamayanlar', 'Oguz Atay Tutunamayanlar'],
  },
];

export async function GET(request) {
  const startedAt = Date.now();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim();
  const title = searchParams.get('title')?.trim();
  const author = searchParams.get('author')?.trim();
  const isbn = searchParams.get('isbn')?.trim();
  const coverOnly = searchParams.get('coverOnly') === '1';
  const mode = searchParams.get('mode') === 'deep' ? 'deep' : 'fast';
  const languagePreference = normalizeLanguagePreference(searchParams.get('language'));
  const debug = searchParams.get('debug') === '1';
  const searchInput = title || query;

  if ((!searchInput || searchInput.length < 3) && !isbn) {
    return NextResponse.json({ results: [], diagnostics: emptyDiagnostics(mode) });
  }

  const cacheKey = normalize([cacheVersion, mode, languagePreference, coverOnly ? 'cover' : 'book', searchInput, author, isbn].filter(Boolean).join('|'));
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < cacheTtl) {
    return timedJson({ ...cached.payload, cached: true }, startedAt);
  }

  try {
    const context = buildSearchContext({ query: searchInput, title, author, isbn, coverOnly, mode, languagePreference });
    const groups = await fetchProviderGroups(context);
    const rawRecords = groups.flatMap((group) => group.records);
    const aggregated = aggregateEditions(rawRecords, context);
    const ranked = rankEditions(aggregated, context);
    const languageCounts = countEditionLanguages(aggregated);
    const coverCandidates = buildCoverCandidates(ranked);
    const results = ranked
      .filter((book) => matchesLanguagePreference(book, context.languagePreference))
      .filter((book) => !coverOnly || book.coverUrl)
      .slice(0, coverOnly ? 8 : searchProfiles[mode].resultLimit)
      .map(toClientBook);
    const diagnostics = buildDiagnostics({ mode, context, groups, rawRecords, aggregated, ranked, languageCounts, startedAt });
    const payload = { results, coverCandidates, diagnostics: debug ? diagnostics : publicDiagnostics(diagnostics) };
    cache.set(cacheKey, { createdAt: Date.now(), payload });
    return timedJson(payload, startedAt);
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Book search failed' }, { status: 500 });
  }
}

function timedJson(payload, startedAt) {
  const response = NextResponse.json(payload);
  response.headers.set('x-liquid-search-ms', String(Date.now() - startedAt));
  return response;
}

function buildSearchContext({ query, title, author, isbn, coverOnly, mode, languagePreference }) {
  const baseTitle = title || query || '';
  const intent = seriesIntentFor([baseTitle, author].filter(Boolean).join(' '));
  const variants = queryVariantsFromCandidates([
    isbn,
    baseTitle,
    author ? `${baseTitle} ${author}` : '',
    author ? `${author} ${baseTitle}` : '',
    ...(intent?.variants || []),
    ...(intent?.publishers || []).flatMap((publisher) => [baseTitle ? `${baseTitle} ${publisher}` : '', intent?.author ? `${intent.author} ${publisher}` : '']),
    intent?.author && intent?.localSeries ? `${intent.author} ${intent.localSeries}` : '',
    ...authorQueryVariants(`${baseTitle} ${author || ''}`),
  ]).slice(0, mode === 'deep' ? 18 : 10);

  return {
    query: baseTitle,
    title: title || baseTitle,
    author: author || intent?.author || '',
    isbn: isbn?.replace(/[^0-9Xx]/g, '') || '',
    coverOnly,
    mode,
    languagePreference,
    intent,
    variants,
    wantsTurkishEdition: languagePreference === 'tr' || languagePreference === 'all' || Boolean(intent?.kitapyurduQueries) || looksTurkish([baseTitle, author].filter(Boolean).join(' ')),
  };
}

async function fetchProviderGroups(context) {
  const profile = searchProfiles[context.mode];
  const googleTasks = [];
  const openLibraryTasks = [];

  if (context.isbn) {
    openLibraryTasks.push(searchOpenLibraryByIsbn(context.isbn, context));
    googleTasks.push(searchGoogleBooks(`isbn:${context.isbn}`, context, { maxResults: profile.googleMaxResults, startIndex: 0, titleOnly: false, legacyFallback: true }));
  }

  context.variants.forEach((variant, index) => {
    const titleOnly = normalize(variant) === normalize(context.title) || index <= 1;
    profile.googlePages.forEach((startIndex) => {
      googleTasks.push(searchGoogleBooks(variant, context, { maxResults: profile.googleMaxResults, startIndex, titleOnly, legacyFallback: true }));
    });
    openLibraryTasks.push(searchOpenLibrary(variant, context, { titleOnly, limit: titleOnly ? profile.openLibraryTitleLimit : profile.openLibraryKeywordLimit }));
  });

  const kitapyurduTask = context.intent?.kitapyurduQueries ? searchKitapyurdu(context) : Promise.resolve(providerResult('Kitapyurdu', [], 0, 0));
  const groups = await Promise.all([
    ...googleTasks.slice(0, context.mode === 'deep' ? 24 : 12),
    ...openLibraryTasks.slice(0, 10),
    kitapyurduTask,
  ]);

  return groups;
}

async function searchGoogleBooks(query, context, { maxResults = 12, startIndex = 0, titleOnly = false, legacyFallback = false } = {}) {
  const params = new URLSearchParams({
    q: titleOnly ? `intitle:${query}` : query,
    maxResults: String(maxResults),
    startIndex: String(startIndex),
    printType: 'books',
    orderBy: 'relevance',
    country: context.wantsTurkishEdition ? 'TR' : 'US',
  });

  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${googleEndpoint}?${params}`, {}, providerTimeoutMs);
  if (!response.ok) return providerResult('Google Books', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.items || []).map((volume, index) => normalizeGoogleBook(volume, { context, query, startIndex, index, legacyFallback }));
  return providerResult('Google Books', records, startedAt, response.status, data.totalItems);
}

async function searchOpenLibrary(query, context, { titleOnly = false, limit = 10 } = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject,publish_year,publish_date,edition_key',
  });
  params.set(titleOnly ? 'title' : 'q', query);

  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${openLibraryEndpoint}?${params}`, {}, providerTimeoutMs);
  if (!response.ok) return providerResult('Open Library', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.docs || []).map((book, index) => normalizeOpenLibraryBook(book, { context, query, index, titleOnly }));
  return providerResult('Open Library', records, startedAt, response.status, data.numFound || data.num_found);
}

async function searchOpenLibraryByIsbn(isbn, context) {
  const params = new URLSearchParams({
    isbn,
    limit: '8',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject,publish_year,publish_date,edition_key',
  });
  const startedAt = Date.now();
  const response = await fetchWithTimeout(`${openLibraryEndpoint}?${params}`, {}, providerTimeoutMs);
  if (!response.ok) return providerResult('Open Library', [], startedAt, response.status);
  const data = await response.json();
  const records = (data.docs || []).map((book, index) => normalizeOpenLibraryBook(book, { context, query: isbn, index, titleOnly: false }));
  return providerResult('Open Library', records, startedAt, response.status, data.numFound || data.num_found);
}

async function searchKitapyurdu(context) {
  const startedAt = Date.now();
  const queries = uniqueValues([...(context.intent?.kitapyurduQueries || []), ...context.variants]).slice(0, searchProfiles[context.mode].kitapyurduQueries);
  const listingResults = [];

  for (const query of queries) {
    const found = await fetchKitapyurduSearch(query, context);
    listingResults.push(...found);
    if (uniqueByUrl(listingResults).length >= searchProfiles[context.mode].kitapyurduProducts) break;
  }

  const limited = uniqueByUrl(listingResults).slice(0, searchProfiles[context.mode].kitapyurduProducts);
  const details = [];
  for (const item of limited) {
    const detailed = await fetchKitapyurduProduct(item, context);
    details.push(detailed || item);
  }

  return providerResult('Kitapyurdu', details.filter(Boolean), startedAt, 200, details.length);
}

async function fetchKitapyurduSearch(query, context) {
  const params = new URLSearchParams({
    route: 'product/list',
    filter_name: query,
  });
  const response = await fetchWithTimeout(`${kitapyurduSearchEndpoint}?${params}`, kitapyurduHeaders(), kitapyurduTimeoutMs);
  if (!response.ok) return [];
  const html = await response.text();
  return parseKitapyurduListing(html, context);
}

async function fetchKitapyurduProduct(item, context) {
  if (!item.productUrl) return item;
  const response = await fetchWithTimeout(item.productUrl, kitapyurduHeaders(), kitapyurduTimeoutMs);
  if (!response.ok) return item;
  const html = await response.text();
  return parseKitapyurduProduct(html, item, context);
}

function providerResult(provider, records, startedAt, status = 200, totalAvailable = null) {
  return {
    provider,
    records: records.filter(Boolean),
    elapsedMs: startedAt ? Date.now() - startedAt : 0,
    status,
    totalAvailable,
  };
}

function normalizeGoogleBook(volume, { context, query, startIndex, index, legacyFallback }) {
  const info = volume.volumeInfo || {};
  const isbn = firstIsbn(info.industryIdentifiers);
  const cover = [
    info.imageLinks?.extraLarge,
    info.imageLinks?.large,
    info.imageLinks?.medium,
    info.imageLinks?.thumbnail,
    info.imageLinks?.smallThumbnail,
  ].find(Boolean);

  return editionRecord({
    id: `google-${volume.id}`,
    source: legacyFallback ? 'Google Books v1 fallback' : 'Google Books',
    providerRank: startIndex + index,
    title: cleanTitle(info.title || ''),
    author: bestAuthorName(info.authors || [], query || context.query),
    authorOriginal: (info.authors || []).join(', '),
    coverUrl: cover?.replace('http://', 'https://') || '',
    language: info.language || '',
    publisher: bestPublisher([info.publisher], query),
    year: yearFromDate(info.publishedDate),
    isbn,
    categories: info.categories || [],
    series: seriesInfo(info.title || '', info.subtitle || '', context),
    sourceWeight: -4,
  });
}

function normalizeOpenLibraryBook(book, { context, query, index, titleOnly }) {
  const isbn = Array.isArray(book.isbn) ? preferIsbn(book.isbn) : '';
  const editionKey = Array.isArray(book.edition_key) ? book.edition_key[0] : '';
  return editionRecord({
    id: `openlibrary-${book.key}-${isbn || editionKey || index}`,
    source: 'Open Library',
    providerRank: index + (titleOnly ? 8 : 18),
    title: cleanTitle(book.title || ''),
    author: bestAuthorName(book.author_name || [], query || context.query),
    authorOriginal: (book.author_name || []).join(', '),
    coverUrl: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
    language: bestLanguage(book.language, context.query),
    publisher: bestPublisher(book.publisher, context.query),
    year: bestYear(book.publish_year, book.publish_date, book.first_publish_year),
    isbn,
    categories: book.subject || [],
    series: seriesInfo(book.title || '', (book.subject || []).join(' '), context),
    editionKey,
    sourceWeight: 4,
  });
}

function parseKitapyurduListing(html, context) {
  const links = [...html.matchAll(/<a[^>]+href="([^"]*\/kitap\/[^"]+\.html[^"]*)"[^>]*class="ky-product-cover"[\s\S]*?(?=<a[^>]+href="[^"]*\/kitap\/|<div class="pagination|$)/gi)];
  const records = links.flatMap((match, index) => {
    const row = match[0];
    const href = match[1];
    const productUrl = stripTracking(htmlDecode(href || ''));
    const title =
      htmlDecode(firstMatch(row, /<span[^>]*class="ky-product-title"[^>]*>([\s\S]*?)<\/span>/i) || firstMatch(row, /<img[^>]+alt="([^"]+)"/i)) ||
      titleFromProductUrl(productUrl);
    const coverUrl = htmlDecode(firstMatch(row, /<img[^>]+(?:src|data-src)="([^"]+)"/i) || '');
    const publisher = htmlDecode(firstMatch(row, /\/yayinevi\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i) || '');
    const author = htmlDecode(firstMatch(row, /\/yazar\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i) || context.intent?.author || '');
    if (!productUrl || !title) return [];
    return [
      editionRecord({
        id: `kitapyurdu-list-${normalize(productUrl) || index}`,
        source: 'Kitapyurdu',
        providerRank: index,
        title,
        author: cleanText(author),
        authorOriginal: cleanText(author),
        coverUrl: normalizeKitapyurduImage(coverUrl),
        language: 'tr',
        publisher: cleanPublisherName(publisher),
        year: '',
        isbn: '',
        categories: [],
        series: seriesInfo(title, '', context),
        productUrl,
        sourceWeight: -22,
      }),
    ];
  });
  return records;
}

function parseKitapyurduProduct(html, item, context) {
  const jsonLd = parseKitapyurduJsonLd(html);
  const title = cleanTitle(jsonLd?.name || item.title || metaContent(html, 'name') || '');
  const author = cleanText(jsonLd?.author?.name || item.author || '');
  const publisher = cleanPublisherName(jsonLd?.publisher?.name || item.publisher || htmlField(html, 'Yayıncı') || htmlField(html, 'Yayınevi'));
  const isbn = String(jsonLd?.isbn || htmlField(html, 'ISBN') || item.isbn || '').replace(/[^0-9Xx]/g, '');
  const language = normalizeLanguage(htmlField(html, 'Dil') || item.language || 'tr');
  const year = yearFromDate(htmlField(html, 'Yayın Tarihi') || item.year || '');
  const coverUrl = normalizeKitapyurduImage(jsonLd?.image || item.coverUrl || metaProperty(html, 'og:image') || '');

  return editionRecord({
    ...item,
    id: `kitapyurdu-${isbn || normalize(item.productUrl || title)}`,
    source: 'Kitapyurdu',
    providerRank: item.providerRank || 0,
    title,
    author: author || context.intent?.author || '',
    authorOriginal: author || context.intent?.author || '',
    coverUrl,
    language,
    publisher,
    year,
    isbn,
    categories: [],
    series: seriesInfo(title, '', context),
    productUrl: item.productUrl,
    sourceWeight: -26,
  });
}

function parseKitapyurduJsonLd(html) {
  const scripts = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((match) => htmlDecode(match[1]).trim());
  for (const script of scripts) {
    if (!/"isbn"\s*:/.test(script) && !/"author"\s*:/.test(script)) continue;
    try {
      const parsed = JSON.parse(script);
      if (parsed?.isbn || parsed?.author || parsed?.['@type'] === 'Book' || parsed?.['@type'] === 'Product') return parsed;
    } catch {
      const title = firstMatch(script, /"name"\s*:\s*"([^"]+)"/);
      const isbn = firstMatch(script, /"isbn"\s*:\s*"([^"]+)"/);
      const image = firstMatch(script, /"image"\s*:\s*"([^"]+)"/);
      const author = firstMatch(script, /"author"\s*:\s*\{[\s\S]*?"name"\s*:\s*"([^"]+)"/);
      const publisher = firstMatch(script, /"publisher"\s*:\s*\{[\s\S]*?"name"\s*:\s*"([^"]+)"/);
      if (title || isbn) return { name: title, isbn, image, author: { name: author }, publisher: { name: publisher } };
    }
  }
  return null;
}

function editionRecord(record) {
  if (!record?.title) return null;
  return {
    id: record.id,
    source: record.source,
    providerRank: record.providerRank || 0,
    sourceWeight: record.sourceWeight || 0,
    title: cleanTitle(record.title),
    author: cleanText(record.author || ''),
    authorOriginal: cleanText(record.authorOriginal || record.author || ''),
    coverUrl: record.coverUrl || '',
    language: record.language || '',
    publisher: cleanPublisherName(record.publisher || ''),
    year: /^\d{4}$/.test(String(record.year || '')) ? String(record.year) : '',
    isbn: record.isbn || '',
    categories: record.categories || [],
    series: record.series || '',
    editionKey: record.editionKey || '',
    productUrl: record.productUrl || '',
  };
}

function aggregateEditions(records, context) {
  const groups = new Map();
  records.filter(Boolean).forEach((record) => {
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
    existing.language ||= record.language;
    existing.series ||= record.series;
    existing.productUrl ||= record.productUrl;
    existing.sourceWeight = Math.min(existing.sourceWeight, record.sourceWeight);
    existing.providerRank = Math.min(existing.providerRank, record.providerRank);
    if (record.author && (!existing.author || authorMatchesIntent(record, context))) existing.author = record.author;
    if (shouldPreferDisplayRecord(record, existing, context)) {
      existing.title = record.title || existing.title;
      existing.author = record.author || existing.author;
      existing.authorOriginal = record.authorOriginal || existing.authorOriginal;
      existing.publisher = record.publisher || existing.publisher;
      existing.language = record.language || existing.language;
      existing.year = record.year || existing.year;
      existing.isbn = record.isbn || existing.isbn;
      existing.coverUrl = record.coverUrl || existing.coverUrl;
      existing.series = record.series || existing.series;
      existing.productUrl = record.productUrl || existing.productUrl;
    }
  });
  return [...groups.values()];
}

function shouldPreferDisplayRecord(candidate, current, context) {
  const candidateSource = normalize(candidate.source);
  const currentSource = normalize(current.source);
  if (candidateSource.includes('kitapyurdu') && !currentSource.includes('kitapyurdu')) return true;
  const candidateLooksTurkish = isTurkishLanguage(candidate.language) || isLikelyTurkishPublisher(candidate.publisher) || containsTurkishChars(candidate.title);
  const currentLooksTurkish = isTurkishLanguage(current.language) || isLikelyTurkishPublisher(current.publisher) || containsTurkishChars(current.title);
  return context.wantsTurkishEdition && candidateLooksTurkish && !currentLooksTurkish;
}

function editionIdentity(record) {
  if (record.isbn) return `isbn:${normalize(record.isbn)}`;
  if (record.productUrl) return `url:${normalize(record.productUrl)}`;
  const title = normalize(record.title);
  const author = normalize(record.author);
  const publisher = normalizePublisher(record.publisher);
  const year = record.year || '';
  const cover = normalize(record.coverUrl);
  return `edition:${title}|${author}|${publisher}|${year}|${cover}`;
}

function rankEditions(editions, context) {
  return editions
    .map((edition) => ({ ...edition, score: scoreEdition(edition, context) }))
    .sort((a, b) => a.score - b.score);
}

function scoreEdition(book, context) {
  const title = normalize(book.title);
  const author = normalize(book.author);
  const publisher = normalize(book.publisher);
  const wantedTitle = normalize(context.title || context.query);
  const wantedAuthor = normalize(context.author || context.intent?.author || '');
  const intent = context.intent;
  let score = book.providerRank * 0.06 + book.sourceWeight;

  if (context.isbn && normalize(book.isbn).includes(normalize(context.isbn))) score -= 140;
  if (title === wantedTitle) score -= 95;
  else if (title.startsWith(wantedTitle)) score -= 68;
  else if (title.includes(wantedTitle)) score -= 42;
  else if (allImportantWordsMatch(wantedTitle, title)) score -= 28;
  else score += 18;

  if (intent) {
    const localSeries = normalize(intent.localSeries || '');
    const originalSeries = normalize(intent.originalSeries || '');
    const seriesHit = (localSeries && title.includes(localSeries)) || (originalSeries && title.includes(originalSeries));
    const orderedTitleIndex = orderedSeriesIndex(book, intent);
    const requestedVolume = requestedSeriesVolume(context.query);
    if (seriesHit) score -= 60;
    if (intent.variants?.some((variant) => title.includes(normalize(variant)))) score -= 30;
    if (wantedAuthor && author.includes(wantedAuthor)) score -= 90;
    else if (wantedAuthor) score += seriesHit ? 160 : 95;
    if (intent.publishers?.some((value) => publisher.includes(normalizePublisher(value)))) score -= 36;
    if (author.includes(wantedAuthor) && isTurkishLanguage(book.language) && isIndividualVolume(book.title)) score -= 80;
    if (context.languagePreference === 'tr' && orderedTitleIndex >= 0) {
      score -= 42;
      score += orderedTitleIndex * 0.4;
      if (requestedVolume) {
        if (orderedTitleIndex + 1 === requestedVolume) score -= 95;
        else score += 16;
      }
    }
  } else if (wantedAuthor) {
    if (author.includes(wantedAuthor) || wantedAuthor.includes(author)) score -= 42;
    else score += 16;
  }

  const queryWords = importantWords(normalize(context.query));
  score -= queryWords.filter((word) => title.includes(word)).length * 5;
  score -= queryWords.filter((word) => author.includes(word)).length * 4;
  score -= queryWords.filter((word) => publisher.includes(word)).length * 3;

  if (context.languagePreference === 'tr') {
    if (isTurkishLanguage(book.language)) score -= 32;
    if (isLikelyTurkishPublisher(book.publisher)) score -= 20;
    if (containsTurkishChars(book.title) || containsTurkishChars(book.publisher)) score -= 8;
    if (isEnglishLanguage(book.language) && !isLikelyTurkishPublisher(book.publisher)) score += 8;
  } else if (context.languagePreference === 'en') {
    if (isEnglishLanguage(book.language)) score -= 34;
    if (isTurkishLanguage(book.language) || isLikelyTurkishPublisher(book.publisher) || containsTurkishChars(book.title)) score += 36;
  } else if (isEnglishLanguage(book.language)) {
    score -= 6;
  }

  if (book.isbn) score -= 10;
  if (book.year) score -= 4;
  if (book.coverUrl) score -= context.coverOnly ? 30 : 8;
  if (book.series) score -= 8;
  if (isIndividualVolume(book.title)) score -= 22;
  if (looksLikeSet(book.title)) score += shouldPreferIndividual(context.query) ? 280 : 40;
  if (hasLatinLetters(context.query) && hasMostlyNonLatin(book.title)) score += 20;
  if (isDostoevskyText(`${context.query} ${book.author}`)) score -= 18;
  return score;
}

function toClientBook(book) {
  const display = displayBookFields(book);
  const editionIdentity = editionIdentityObject(book);
  return {
    id: `${book.source}-${book.id}`,
    source: book.sources.join(', '),
    editionIdentity,
    editionTitle: book.title,
    editionAuthor: book.author,
    editionLanguage: book.language,
    editionPublisher: book.publisher,
    editionYear: book.year,
    editionISBN: book.isbn,
    editionCover: book.coverUrl,
    editionSeries: book.series,
    editionSource: book.sources.join(', '),
    title: display.displayTitle,
    author: display.displayAuthor,
    author_original: book.authorOriginal,
    cover_url: display.displayCover,
    language: display.displayLanguage,
    languageLabel: languageLabel(display.displayLanguage),
    publisher: display.displayPublisher,
    displayTitle: display.displayTitle,
    displayAuthor: display.displayAuthor,
    displayPublisher: display.displayPublisher,
    displayLanguage: display.displayLanguage,
    displayCover: display.displayCover,
    year: book.year,
    isbn: book.isbn,
    series: book.series,
    metadataTags: metadataTags({
      year: book.year,
      language: display.displayLanguage,
      categories: book.categories,
      publisher: display.displayPublisher,
      isbn: book.isbn,
      series: book.series,
    }),
    score: Math.round(book.score * 100) / 100,
  };
}

function toCoverCandidate(book) {
  const display = displayBookFields(book);
  return {
    id: `${book.source}-${book.id}`,
    editionIdentity: editionIdentityObject(book),
    cover_url: display.displayCover,
    displayCover: display.displayCover,
    title: display.displayTitle,
    displayTitle: display.displayTitle,
    author: display.displayAuthor,
    language: display.displayLanguage,
    languageLabel: languageLabel(display.displayLanguage),
    publisher: display.displayPublisher,
    isbn: book.isbn,
    series: book.series,
    source: book.sources.join(', '),
  };
}

function displayBookFields(book) {
  return {
    displayTitle: book.title,
    displayAuthor: book.author,
    displayPublisher: book.publisher,
    displayLanguage: book.language,
    displayCover: book.coverUrl,
  };
}

function editionIdentityObject(book) {
  return {
    editionTitle: book.title,
    editionAuthor: book.author,
    editionLanguage: book.language,
    editionPublisher: book.publisher,
    editionYear: book.year,
    editionISBN: book.isbn,
    editionCover: book.coverUrl,
    editionSeries: book.series,
    editionSource: Array.isArray(book.sources) ? book.sources.join(', ') : book.source,
  };
}

function buildCoverCandidates(ranked) {
  const seen = new Set();
  const selected = [];
  const sameSeries = [];
  const otherLanguage = [];

  ranked.forEach((book) => {
    const coverUrl = book.coverUrl || '';
    if (!coverUrl) return;
    const key = coverIdentity(book);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const candidate = toCoverCandidate(book);
    if (book.providerRank <= 2 || isConfidentTurkishEdition(book)) selected.push(candidate);
    else if (book.series) sameSeries.push(candidate);
    else otherLanguage.push(candidate);
  });

  return [...selected, ...sameSeries, ...otherLanguage].slice(0, 36);
}

function coverIdentity(book) {
  const coverUrl = stripImageQuery(book.coverUrl);
  const openLibraryCover = coverUrl.match(/covers\.openlibrary\.org\/b\/id\/([^/?#]+)/i)?.[1];
  if (openLibraryCover) return `ol:${openLibraryCover}`;
  const kitapyurduImage = coverUrl.match(/kitapyurdu\.com\/v1\/getImage\/fn:([^/?#]+)/i)?.[1];
  if (kitapyurduImage) return `ky:${kitapyurduImage}`;
  if (coverUrl) return `url:${normalize(coverUrl)}`;
  if (book.isbn && book.source) return `isbn-source:${normalize(book.isbn)}:${normalize(book.source)}`;
  return '';
}

function stripImageQuery(url = '') {
  try {
    const parsed = new URL(url);
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return String(url).split(/[?#]/)[0];
  }
}

function countEditionLanguages(editions) {
  return {
    turkish: editions.filter(isConfidentTurkishEdition).length,
    english: editions.filter(isConfidentEnglishEdition).length,
    all: editions.length,
  };
}

function matchesLanguagePreference(book, preference) {
  if (preference === 'tr') return isConfidentTurkishEdition(book);
  if (preference === 'en') return isConfidentEnglishEdition(book);
  return true;
}

function isConfidentTurkishEdition(book) {
  return isTurkishLanguage(book.language) || (Array.isArray(book.sources) && book.sources.some((source) => normalize(source).includes('kitapyurdu')));
}

function isConfidentEnglishEdition(book) {
  return isEnglishLanguage(book.language);
}

function buildDiagnostics({ mode, context, groups, rawRecords, aggregated, ranked, languageCounts, startedAt }) {
  return {
    mode,
    elapsedMs: Date.now() - startedAt,
    query: context.query,
    intent: context.intent?.id || '',
    providers: groups
      .filter((group) => group.records.length > 0)
      .map((group) => ({ provider: group.provider, records: group.records.length, totalAvailable: group.totalAvailable, elapsedMs: group.elapsedMs, status: group.status })),
    rawRecords: rawRecords.length,
    dedupedEditions: aggregated.length,
    languageCounts,
    turkishEditions: languageCounts.turkish,
    englishEditions: languageCounts.english,
    uniquePublishers: uniqueValues(aggregated.map((book) => cleanPublisherName(book.publisher)).filter(Boolean)).length,
    mergeDebug: buildMergeDebug(rawRecords, aggregated, ['9789944821117', '9786052990186']),
    top15: ranked.slice(0, 15).map((book) => ({
      title: book.title,
      author: book.author,
      language: book.language,
      publisher: book.publisher,
      year: book.year,
      isbn: book.isbn,
      source: book.sources.join(', '),
      score: Math.round(book.score * 100) / 100,
    })),
  };
}

function buildMergeDebug(rawRecords, aggregated, isbns) {
  return isbns
    .map((isbn) => {
      const normalizedIsbn = normalize(isbn);
      const providerRecords = rawRecords
        .filter((record) => normalize(record.isbn) === normalizedIsbn)
        .map((record) => ({
          source: record.source,
          title: record.title,
          author: record.author,
          language: record.language,
          publisher: record.publisher,
          year: record.year,
          isbn: record.isbn,
          coverUrl: record.coverUrl,
        }));
      const merged = aggregated.find((record) => normalize(record.isbn) === normalizedIsbn);
      return {
        isbn,
        providerRecords,
        mergedEdition: merged
          ? {
              title: merged.title,
              author: merged.author,
              language: merged.language,
              publisher: merged.publisher,
              year: merged.year,
              isbn: merged.isbn,
              coverUrl: merged.coverUrl,
              source: merged.sources.join(', '),
            }
          : null,
        finalDisplay: merged ? toClientBook(merged) : null,
      };
    })
    .filter((entry) => entry.providerRecords.length > 0 || entry.mergedEdition);
}

function publicDiagnostics(diagnostics) {
  return {
    mode: diagnostics.mode,
    elapsedMs: diagnostics.elapsedMs,
    languageCounts: diagnostics.languageCounts,
    dedupedEditions: diagnostics.dedupedEditions,
    turkishEditions: diagnostics.turkishEditions,
    englishEditions: diagnostics.englishEditions,
    uniquePublishers: diagnostics.uniquePublishers,
  };
}

function emptyDiagnostics(mode) {
  return {
    mode,
    elapsedMs: 0,
    languageCounts: { turkish: 0, english: 0, all: 0 },
    dedupedEditions: 0,
    turkishEditions: 0,
    englishEditions: 0,
    uniquePublishers: 0,
  };
}

async function fetchWithTimeout(url, headers = {}, timeoutMs = providerTimeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers,
      next: { revalidate: 3600 },
    });
  } catch {
    return { ok: false, status: 0, json: async () => ({}), text: async () => '' };
  } finally {
    clearTimeout(timeout);
  }
}

function kitapyurduHeaders() {
  return {
    'User-Agent': 'Mozilla/5.0 LiquidBookshelfMetadata/1.0',
    Accept: 'text/html,application/xhtml+xml',
  };
}

function firstIsbn(identifiers = []) {
  return identifiers.find((item) => item.type === 'ISBN_13')?.identifier || identifiers[0]?.identifier || '';
}

function preferIsbn(isbns = []) {
  return isbns.find((isbn) => String(isbn).replace(/[^0-9Xx]/g, '').length === 13) || isbns[0] || '';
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
  const intent = seriesIntentFor(query);
  const variants = [query, normalized, lower, ...(intent?.variants || []), ...authorQueryVariants(query)];
  if (looksTurkish(query)) variants.push(`${query} Türkçe`, `${normalized} yayinlari`, `${normalized} yayinevi`);
  return uniqueValues(variants.map((variant) => variant.trim()).filter(Boolean)).slice(0, 16);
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
    ['dystopian', 'Dystopian'],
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

function seriesIntentFor(value = '') {
  const normalized = normalize(value);
  return seriesIntents.find((intent) => intent.triggers.some((trigger) => normalized.includes(normalize(trigger))));
}

function authorMatchesIntent(book, context) {
  const wantedAuthor = normalize(context.intent?.author || context.author || '');
  return wantedAuthor && normalize(book.author).includes(wantedAuthor);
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
  const clean = cleanText(value)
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
  if (normalized.length < 2 || /^\d+$/.test(normalized)) return '';
  return clean
    .split(' ')
    .slice(0, 8)
    .map((word) => {
      const lower = word.toLocaleLowerCase('tr');
      if (['ve', 'and', '&'].includes(lower)) return lower;
      return word.charAt(0).toLocaleUpperCase('tr') + word.slice(1).toLocaleLowerCase('tr');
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

function uniqueByUrl(records) {
  const seen = new Set();
  return records.filter((record) => {
    const key = record.productUrl || editionIdentity(record);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isLikelyTurkishPublisher(value = '') {
  const normalized = normalize(value);
  return (
    looksTurkish(value) ||
    /\b(yayinlari|yayinevi|yayincilik|kitap|kitaplari)\b/.test(normalized) ||
    ['epsilon', 'pegasus', 'panama', 'ithaki', 'can', 'yapi kredi', 'is bankasi', 'alfa', 'marti'].some((name) => normalized.includes(name))
  );
}

function bestAuthorName(authors = [], query = '') {
  const values = (Array.isArray(authors) ? authors : [authors]).map((author) => cleanText(author)).filter(Boolean);
  if (values.length === 0) return seriesIntentFor(query)?.author || '';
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
  return ['tr', 'tur', 'turkish', 'türkçe', 'turkce'].includes(String(language).toLocaleLowerCase('tr'));
}

function isEnglishLanguage(language = '') {
  return ['en', 'eng', 'english'].includes(String(language).toLowerCase());
}

function languageLabel(language = '') {
  if (isTurkishLanguage(language)) return 'Turkish';
  if (isEnglishLanguage(language)) return 'English';
  return language;
}

function normalizeLanguage(value = '') {
  if (isTurkishLanguage(value)) return 'tr';
  if (isEnglishLanguage(value)) return 'en';
  return String(value || '').toLowerCase();
}

function normalizeLanguagePreference(value = '') {
  if (value === 'en') return 'en';
  if (value === 'all') return 'all';
  return 'tr';
}

function seriesInfo(title = '', subtitle = '', context = {}) {
  const haystack = `${title} ${subtitle}`;
  const volume = volumeNumber(haystack);
  const intent = context.intent || seriesIntentFor(`${title} ${context.query || ''}`);
  if (intent?.localSeries && normalize(title).includes(normalize(intent.localSeries))) return volume ? `${intent.localSeries} #${volume}` : intent.localSeries;
  if (intent?.originalSeries && normalize(title).includes(normalize(intent.originalSeries))) return volume ? `${intent.originalSeries} #${volume}` : intent.originalSeries;
  if (volume) return `Volume #${volume}`;
  return '';
}

function volumeNumber(value = '') {
  return (
    value.match(/(?:#|no\.?|cilt|kitap|volume|vol\.?)\s*(\d{1,2})/i)?.[1] ||
    value.match(/\b(\d{1,2})\s*[./-]?\s*(?:kitap|cilt)\b/i)?.[1] ||
    value.match(/\b(20[0-9]{2})\b/)?.[1] ||
    ''
  );
}

function requestedSeriesVolume(query = '') {
  const number = normalize(query).match(/\b(\d{1,2})\b/)?.[1];
  if (!number) return 0;
  const parsed = Number(number);
  return parsed > 0 && parsed < 40 ? parsed : 0;
}

function orderedSeriesIndex(book, intent = {}) {
  if (!intent.orderedTitles?.length) return -1;
  const title = normalize(book.title);
  return intent.orderedTitles.findIndex((orderedTitle) => title.includes(normalize(orderedTitle)));
}

function isIndividualVolume(value = '') {
  return Boolean(volumeNumber(value)) || /\b(son dilek|kader kilici|elflerin kani|nefret cagi|atesle imtihan|kirlangic kulesi|golun hanimi|firtina mevsimi)\b/.test(normalize(value));
}

function looksLikeSet(value = '') {
  return /\b(set|box set|collection|complete|series|bundle|takim|seti|koleksiyon|tum seri|butun seri|kutulu|kitaplik set)\b/.test(normalize(value));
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

function cleanTitle(title = '') {
  return cleanText(title);
}

function cleanText(value = '') {
  return htmlDecode(String(value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function htmlDecode(value = '') {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&uuml;/g, 'ü')
    .replace(/&Uuml;/g, 'Ü')
    .replace(/&ouml;/g, 'ö')
    .replace(/&Ouml;/g, 'Ö')
    .replace(/&ccedil;/g, 'ç')
    .replace(/&Ccedil;/g, 'Ç')
    .replace(/&uuml;/g, 'ü')
    .replace(/&rsquo;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTracking(url = '') {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    parsed.search = '';
    return parsed.toString();
  } catch {
    return url.split('?')[0];
  }
}

function titleFromProductUrl(url = '') {
  const slug = firstMatch(url, /\/kitap\/([^/]+)\//i);
  if (!slug) return '';
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase('tr') + word.slice(1))
    .join(' ');
}

function normalizeKitapyurduImage(url = '') {
  const clean = htmlDecode(url).replace(/\\\//g, '/');
  if (!clean) return '';
  return clean.startsWith('//') ? `https:${clean}` : clean;
}

function firstMatch(value, pattern) {
  return value.match(pattern)?.[1] || '';
}

function metaContent(html, name) {
  return htmlDecode(firstMatch(html, new RegExp(`<meta[^>]+itemprop=["']${name}["'][^>]+content=["']([^"']+)["']`, 'i')));
}

function metaProperty(html, property) {
  return htmlDecode(firstMatch(html, new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i')));
}

function htmlField(html, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return cleanText(firstMatch(html, new RegExp(`<td>\\s*${escaped}\\s*:?\\s*<\\/td>\\s*<td>([\\s\\S]*?)<\\/td>`, 'i')));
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
