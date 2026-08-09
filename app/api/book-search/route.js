import { NextResponse } from 'next/server';

const googleEndpoint = 'https://www.googleapis.com/books/v1/volumes';
const openLibraryEndpoint = 'https://openlibrary.org/search.json';
const cache = new Map();
const cacheTtl = 1000 * 60 * 10;
const providerTimeoutMs = 3200;
const maxProviderCalls = 28;

const localizedTitleAliases = [
  {
    triggers: ['saftirik', 'diary of a wimpy kid'],
    variants: [
      'Saftirik',
      'Saftirik Gregin Günlüğü',
      'Saftirik Gregin Gunlugu',
      'Diary of a Wimpy Kid',
      'Jeff Kinney Saftirik',
      'Jeff Kinney Gregin Günlüğü',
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
    variants: ['Şeker Portakalı', 'Seker Portakali', 'Meu Pé de Laranja Lima', 'José Mauro de Vasconcelos'],
    author: 'José Mauro de Vasconcelos',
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
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim();
  const title = searchParams.get('title')?.trim();
  const author = searchParams.get('author')?.trim();
  const isbn = searchParams.get('isbn')?.trim();
  const coverOnly = searchParams.get('coverOnly') === '1';
  const searchInput = title || query;

  if ((!searchInput || searchInput.length < 3) && !isbn) {
    return NextResponse.json({ results: [] });
  }

  const cacheKey = normalize([coverOnly ? 'cover' : 'book', searchInput, author, isbn].filter(Boolean).join('|'));
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < cacheTtl) {
    return NextResponse.json({ results: cached.results, cached: true });
  }

  try {
    const searches = buildSearches({ query: searchInput, title, author, isbn });
    const settled = await Promise.allSettled(searches);
    const merged = settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
    const results = rankResults(uniqueResults(merged), searchInput, { title, author, isbn, coverOnly })
      .filter((book) => !coverOnly || book.cover_url)
      .slice(0, coverOnly ? 8 : 18);
    cache.set(cacheKey, { createdAt: Date.now(), results });

    return NextResponse.json({ results });
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Book search failed' }, { status: 500 });
  }
}

function buildSearches({ query, title, author, isbn }) {
  const searches = [];
  const baseTitle = title || query || '';
  const candidates = [];

  if (isbn) {
    candidates.push(isbn);
    searches.push(searchOpenLibraryByIsbn(isbn), searchGoogleBooks(`isbn:${isbn}`, false, false));
  }

  if (baseTitle && author) {
    candidates.push(`"${baseTitle}" "${author}"`, `${baseTitle} ${author}`, `${author} ${baseTitle}`);
  }

  if (baseTitle) {
    candidates.push(baseTitle);
    const alias = localizedAliasFor(baseTitle);
    if (alias) {
      candidates.push(...alias.variants);
      if (alias.author) candidates.push(`${alias.author} ${alias.variants[0]}`);
    }
  }

  const variants = queryVariantsFromCandidates(candidates).slice(0, 18);

  variants.forEach((variant) => {
    const isTitleOnly = normalize(variant) === normalize(baseTitle);
    searches.push(
      searchGoogleBooks(variant, true, isTitleOnly),
      searchGoogleBooks(variant, false, false),
      searchOpenLibrary(variant, isTitleOnly),
      searchOpenLibrary(variant, false),
    );
  });

  return searches.slice(0, maxProviderCalls);
}

function queryVariantsFromCandidates(candidates) {
  const seen = new Set();
  const variants = [];

  candidates
    .map((candidate) => candidate.trim())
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

async function searchGoogleBooks(query, turkishFirst, titleOnly) {
  const params = new URLSearchParams({
    q: titleOnly ? `intitle:${query}` : query,
    maxResults: '20',
    printType: 'books',
    orderBy: 'relevance',
    country: turkishFirst ? 'TR' : 'US',
  });
  if (turkishFirst) params.set('langRestrict', 'tr');

  const response = await fetchWithTimeout(`${googleEndpoint}?${params}`);
  if (!response.ok) return [];

  const data = await response.json();
  return (data.items || []).map((volume) => {
    const info = volume.volumeInfo || {};
    const authors = info.authors || [];
    const year = info.publishedDate?.slice(0, 4) || '';
    const publisher = bestPublisher([info.publisher], query);
    const cover =
      info.imageLinks?.extraLarge ||
      info.imageLinks?.large ||
      info.imageLinks?.medium ||
      info.imageLinks?.thumbnail ||
      info.imageLinks?.smallThumbnail ||
      '';
    const industryIsbn = firstIsbn(info.industryIdentifiers);
    const series = seriesInfo(info.title || '', info.subtitle || '', query);

    return {
      id: `google-${volume.id}`,
      source: 'Google Books',
      title: cleanTitle(info.title || ''),
      author: bestAuthorName(authors, query),
      author_original: authors.join(', '),
      cover_url: cover.replace('http://', 'https://'),
      language: info.language || '',
      languageLabel: languageLabel(info.language),
      publisher,
      year,
      isbn: industryIsbn,
      series,
      metadataTags: metadataTags({
        year,
        language: info.language,
        categories: info.categories,
        publisher,
        isbn: industryIsbn,
        series,
      }),
      sourcePriority: turkishFirst || info.language === 'tr' ? 0 : 1,
    };
  });
}

async function searchOpenLibrary(query, titleOnly) {
  const params = new URLSearchParams({
    limit: titleOnly ? '25' : '18',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject,edition_count,edition_key',
  });
  params.set(titleOnly ? 'title' : 'q', query);

  const response = await fetchWithTimeout(`${openLibraryEndpoint}?${params}`);
  if (!response.ok) return [];

  const data = await response.json();
  return (data.docs || []).map((book) => {
    const language = bestLanguage(book.language, query);
    const publisher = bestPublisher(book.publisher, query);
    const year = book.first_publish_year ? String(book.first_publish_year) : '';
    const author = bestAuthorName(book.author_name || [], query);
    const selectedIsbn = Array.isArray(book.isbn) ? preferIsbn(book.isbn) : '';
    const series = seriesInfo(book.title || '', (book.subject || []).join(' '), query);

    return {
      id: `openlibrary-${book.key}-${selectedIsbn || book.cover_i || book.first_publish_year || ''}`,
      source: 'Open Library',
      title: cleanTitle(book.title || ''),
      author,
      author_original: (book.author_name || []).join(', '),
      cover_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
      language,
      languageLabel: languageLabel(language),
      publisher,
      year,
      isbn: selectedIsbn,
      series,
      metadataTags: metadataTags({
        year,
        language,
        categories: book.subject,
        publisher,
        isbn: selectedIsbn,
        series,
      }),
      sourcePriority: titleOnly ? 1 : 2,
    };
  });
}

async function searchOpenLibraryByIsbn(isbn) {
  const cleanIsbn = isbn.replace(/[^0-9Xx]/g, '');
  if (!cleanIsbn) return [];
  const params = new URLSearchParams({
    isbn: cleanIsbn,
    limit: '10',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject',
  });

  const response = await fetchWithTimeout(`${openLibraryEndpoint}?${params}`);
  if (!response.ok) return [];

  const data = await response.json();
  return (data.docs || []).map((book) => {
    const language = bestLanguage(book.language, isbn);
    const publisher = bestPublisher(book.publisher, isbn);
    const year = book.first_publish_year ? String(book.first_publish_year) : '';
    const author = bestAuthorName(book.author_name || [], isbn);
    const series = seriesInfo(book.title || '', (book.subject || []).join(' '), isbn);

    return {
      id: `openlibrary-isbn-${book.key}`,
      source: 'Open Library',
      title: cleanTitle(book.title || ''),
      author,
      author_original: (book.author_name || []).join(', '),
      cover_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
      language,
      languageLabel: languageLabel(language),
      publisher,
      year,
      isbn: Array.isArray(book.isbn) ? preferIsbn(book.isbn) : cleanIsbn,
      series,
      metadataTags: metadataTags({
        year,
        language,
        categories: book.subject,
        publisher,
        isbn: cleanIsbn,
        series,
      }),
      sourcePriority: -2,
    };
  });
}

function firstIsbn(identifiers = []) {
  return identifiers.find((item) => item.type === 'ISBN_13')?.identifier || identifiers[0]?.identifier || '';
}

function preferIsbn(isbns = []) {
  return isbns.find((isbn) => String(isbn).replace(/[^0-9Xx]/g, '').length === 13) || isbns[0] || '';
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), providerTimeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
  } catch {
    return { ok: false, json: async () => ({}) };
  } finally {
    clearTimeout(timeout);
  }
}

function uniqueResults(results) {
  const seen = new Set();
  return results.filter((book) => {
    if (!book.title) return false;
    const editionKey = book.isbn || `${book.year || ''}|${normalizePublisher(book.publisher)}|${book.cover_url || ''}`;
    const key = `${normalize(book.title)}|${normalize(book.author)}|${editionKey}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function rankResults(results, query, context = {}) {
  return results
    .map((book, index) => ({ ...book, score: scoreBook(book, query, index, context) }))
    .sort((a, b) => a.score - b.score);
}

function scoreBook(book, query, index, context = {}) {
  const normalizedQuery = normalize(query);
  const wantedTitle = normalize(context.title || query);
  const wantedAuthor = normalize(context.author || '');
  const wantedIsbn = normalize(context.isbn || '');
  const normalizedTitle = normalize(book.title);
  const normalizedAuthor = normalize(book.author);
  const normalizedPublisher = normalize(book.publisher);
  const alias = localizedAliasFor(query);
  const wantsTurkishEdition = looksTurkish([query, context.title, context.author].filter(Boolean).join(' '));
  let score = index * 0.03 + (book.sourcePriority || 0);

  if (wantedIsbn && normalize(book.isbn).includes(wantedIsbn)) score -= 80;

  if (normalizedTitle === wantedTitle) score -= 100;
  else if (normalizedTitle.startsWith(`${wantedTitle} `) || normalizedTitle.startsWith(wantedTitle)) score -= 68;
  else if (normalizedTitle.includes(` ${wantedTitle} `)) score -= 36;
  else if (normalizedTitle.includes(wantedTitle)) score -= 22;
  else if (normalizedTitle === normalizedQuery) score -= 80;
  else if (normalizedTitle.includes(normalizedQuery)) score -= 14;
  else score += 26;

  if (alias) {
    if (alias.variants.some((variant) => normalize(book.title).includes(normalize(variant)))) score -= 36;
    if (alias.author && normalizedAuthor.includes(normalize(alias.author))) score -= 24;
    if (alias.author && normalizedAuthor && !normalizedAuthor.includes(normalize(alias.author))) score += 42;
    if (alias.localSeries && normalize(book.title).includes(normalize(alias.localSeries))) score -= 30;
    if (alias.originalSeries && normalize(book.title).includes(normalize(alias.originalSeries)) && !wantsTurkishEdition) score -= 10;
  }

  const queryWords = wantedTitle.split(' ').filter(Boolean);
  const matchedWords = queryWords.filter((word) => normalizedTitle.split(' ').includes(word)).length;
  score -= matchedWords * 5;

  const broadQueryWords = normalizedQuery.split(' ').filter((word) => word.length > 2);
  score -= broadQueryWords.filter((word) => normalizedAuthor.includes(word)).length * 4;
  score -= broadQueryWords.filter((word) => normalizedPublisher.includes(word)).length * 3;

  if (wantedAuthor) {
    if (normalizedAuthor === wantedAuthor) score -= 42;
    else if (normalizedAuthor.includes(wantedAuthor) || wantedAuthor.includes(normalizedAuthor)) score -= 26;
    else {
      const authorWords = wantedAuthor.split(' ').filter((word) => word.length > 2);
      score -= authorWords.filter((word) => normalizedAuthor.includes(word)).length * 8;
    }
  }

  if (book.cover_url) score -= context.coverOnly ? 28 : 8;
  if (book.author) score -= 6;
  if (book.publisher) score -= 3;
  if (book.year) score -= 2;
  if (book.isbn) score -= 3;
  if (book.series) score -= 3;

  if (wantsTurkishEdition) {
    if (isTurkishLanguage(book.language)) score -= 18;
    if (isLikelyTurkishPublisher(book.publisher)) score -= 14;
    if (isEnglishLanguage(book.language) && !isLikelyTurkishPublisher(book.publisher)) score += 10;
  } else if (isEnglishLanguage(book.language)) {
    score -= 5;
  } else if (book.language && !isTurkishLanguage(book.language)) {
    score += 2;
  }

  if (looksLikeSet(book.title)) score += shouldPreferIndividual(query) ? 80 : 10;
  if (hasVolumeSignal(wantedTitle) && volumeSignal(normalizedTitle) === volumeSignal(wantedTitle)) score -= 12;
  if (!hasVolumeSignal(wantedTitle) && hasVolumeSignal(normalizedTitle)) score -= 6;

  if (isDostoevskyText(query)) {
    if (isTurkishLanguage(book.language) || isLikelyTurkishPublisher(book.publisher)) score -= 14;
    if (isEnglishLanguage(book.language) && !isLikelyTurkishPublisher(book.publisher)) score += 10;
  }
  if (hasLatinLetters(query) && hasMostlyNonLatin(book.title)) score += 18;
  if (normalizedAuthor.includes('victor hugo') && ['sefiller', 'les miserables'].includes(normalizedQuery)) score -= 18;
  if (normalizedTitle === 'les miserables' && normalizedQuery === 'sefiller') score -= 35;
  if (isDostoevskyText(`${normalizedAuthor} ${normalizedQuery}`)) score -= 20;
  if (normalizedAuthor.includes('george orwell') && normalizedQuery === '1984') score -= 10;
  if (normalizedAuthor.includes('tolkien') && normalizedQuery === 'the hobbit') score -= 10;
  if (['j r r tolkien', 'jrr tolkien'].includes(normalizedAuthor) && normalizedQuery === 'the hobbit') score -= 14;

  return score;
}

function hasVolumeSignal(value = '') {
  return /\b(\d+|i{1,4}|v|cilt|volume|vol|kitap)\b/.test(normalize(value));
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
  if (isDostoevskyText(value)) return true;
  const normalized = normalize(value);
  return /[çğıöşüÇĞİÖŞÜ]/.test(value) ||
    ['sefiller', 'tutunamayanlar', 'kurk', 'mantolu', 'madonna', 'seker', 'portakali', 'saftirik', 'gregin', 'yayinlari', 'yayinevi'].some((word) =>
      normalized.includes(word),
    );
}

function localizedAliasFor(value = '') {
  const normalized = normalize(value);
  return localizedTitleAliases.find((alias) => alias.triggers.some((trigger) => normalized.includes(normalize(trigger))));
}

function isTurkishLanguage(language = '') {
  return ['tr', 'tur', 'turkish'].includes(language.toLowerCase());
}

function isEnglishLanguage(language = '') {
  return ['en', 'eng', 'english'].includes(language.toLowerCase());
}

function languageLabel(language = '') {
  if (isTurkishLanguage(language)) return 'Turkish';
  if (isEnglishLanguage(language)) return 'English';
  return language;
}

function uniqueQueryVariants(query) {
  const normalized = normalize(query);
  const lower = query.toLocaleLowerCase('tr').trim();
  const ascii = normalized;
  const alias = localizedAliasFor(query);
  const authorVariants = authorQueryVariants(query);
  return [...new Set([query, lower, ascii, ...(alias?.variants || []), ...authorVariants].map((variant) => variant.trim()).filter(Boolean))].slice(0, 10);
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
  return [...new Set(tags)].slice(0, 10);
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
  const values = Array.isArray(languages) ? languages.filter(Boolean) : [languages].filter(Boolean);
  if (looksTurkish(query)) {
    return values.find((language) => isTurkishLanguage(language)) || values[0] || '';
  }
  return values.find((language) => isEnglishLanguage(language)) || values[0] || '';
}

function bestPublisher(publishers = [], query = '') {
  const values = (Array.isArray(publishers) ? publishers : [publishers])
    .map(cleanPublisherName)
    .filter(Boolean);
  if (values.length === 0) return '';

  const unique = uniqueByNormalized(values);
  if (looksTurkish(query)) {
    return unique.find((publisher) => isLikelyTurkishPublisher(publisher)) || unique[0];
  }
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
    .slice(0, 7)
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

function isLikelyTurkishPublisher(value = '') {
  const normalized = normalize(value);
  return (
    looksTurkish(value) ||
    /\b(yayinlari|yayinevi|yayincilik|kitap|kitaplari)\b/.test(normalized)
  );
}

function bestAuthorName(authors = [], query = '') {
  const values = (Array.isArray(authors) ? authors : [authors]).map((author) => String(author || '').trim()).filter(Boolean);
  if (values.length === 0) return localizedAliasFor(query)?.author || '';

  const alias = preferredAuthorAlias(values.join(' ') || query);
  const latin = values.find((author) => hasLatinLetters(author) && !hasMostlyNonLatin(author));
  if (latin) return applyPreferredAuthorAlias(latin, query);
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
    'Фёдор Достоевский',
  ];
}

function preferredAuthorAlias(value = '') {
  if (isDostoevskyText(value)) {
    return 'Fyodor Dostoyevski';
  }
  return '';
}

function isDostoevskyText(value = '') {
  const normalized = normalize(value);
  return (
    normalized.includes('dostoevsky') ||
    normalized.includes('dostoyevski') ||
    normalized.includes('dostoyevsky') ||
    normalized.includes('dostoevski') ||
    normalized.includes('dostoyevskiy') ||
    /[Дд]остоевск/.test(value)
  );
}

function applyPreferredAuthorAlias(author = '', query = '') {
  const alias = preferredAuthorAlias(`${author} ${query}`);
  if (!alias) return author;
  const normalized = normalize(author);
  if (normalized.includes('fyodor') || normalized.includes('fedor') || /[Дд]остоевск/.test(author)) return alias;
  if (normalized === 'dostoevsky' || normalized === 'dostoyevski') return alias;
  return author;
}

function seriesInfo(title = '', subtitle = '', query = '') {
  const haystack = `${title} ${subtitle}`;
  const volume = haystack.match(/(?:#|no\.?|cilt|kitap|volume|vol\.?)\s*(\d+)/i)?.[1] || title.match(/\b(\d{1,2})\b/)?.[1] || '';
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

function hasLatinLetters(value = '') {
  return /[a-zA-Z]/.test(value);
}

function hasMostlyNonLatin(value = '') {
  const compact = value.replace(/\s/g, '');
  if (!compact) return false;
  const nonLatin = compact.replace(/[a-zA-Z0-9.,'-]/g, '').length;
  return nonLatin / compact.length > 0.35;
}
