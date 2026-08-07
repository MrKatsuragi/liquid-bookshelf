import { NextResponse } from 'next/server';

const googleEndpoint = 'https://www.googleapis.com/books/v1/volumes';
const openLibraryEndpoint = 'https://openlibrary.org/search.json';
const cache = new Map();
const cacheTtl = 1000 * 60 * 10;
const providerTimeoutMs = 2600;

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
      .slice(0, coverOnly ? 6 : 12);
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
    searches.push(searchOpenLibraryByIsbn(isbn));
  }

  if (baseTitle && author) {
    candidates.push(`"${baseTitle}" "${author}"`, `${baseTitle} ${author}`, `${author} ${baseTitle}`);
  }

  if (baseTitle) {
    candidates.push(baseTitle);
  }

  const variants = queryVariantsFromCandidates(candidates).slice(0, 10);

  variants.forEach((variant) => {
    const isTitleOnly = normalize(variant) === normalize(baseTitle);
    searches.push(
      searchGoogleBooks(variant, true, isTitleOnly),
      searchGoogleBooks(variant, false, false),
      searchOpenLibrary(variant, isTitleOnly),
      searchOpenLibrary(variant, false),
    );
  });

  return searches;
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

async function searchGoogleBooks(query, turkishOnly, titleOnly) {
  const params = new URLSearchParams({
    q: titleOnly ? `intitle:${query}` : query,
    maxResults: '12',
    printType: 'books',
    orderBy: 'relevance',
    country: turkishOnly ? 'TR' : 'US',
  });
  if (turkishOnly) params.set('langRestrict', 'tr');

  const response = await fetchWithTimeout(`${googleEndpoint}?${params}`);
  if (!response.ok) return [];

  const data = await response.json();
  return (data.items || []).map((volume) => {
    const info = volume.volumeInfo || {};
    const authors = info.authors || [];
    const year = info.publishedDate?.slice(0, 4) || '';
    const cover =
      info.imageLinks?.extraLarge ||
      info.imageLinks?.large ||
      info.imageLinks?.medium ||
      info.imageLinks?.thumbnail ||
      info.imageLinks?.smallThumbnail ||
      '';

    return {
      id: `google-${volume.id}`,
      source: 'Google Books',
      title: info.title || '',
      author: authors.join(', '),
      cover_url: cover.replace('http://', 'https://'),
      language: info.language || '',
      languageLabel: languageLabel(info.language),
      publisher: info.publisher || '',
      year,
      isbn: firstIsbn(info.industryIdentifiers),
      metadataTags: metadataTags({
        year,
        language: info.language,
        categories: info.categories,
        publisher: info.publisher,
      }),
      sourcePriority: turkishOnly || info.language === 'tr' ? 0 : 1,
    };
  });
}

async function searchOpenLibrary(query, titleOnly) {
  const params = new URLSearchParams({
    limit: titleOnly ? '12' : '8',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject',
  });
  params.set(titleOnly ? 'title' : 'q', query);

  const response = await fetchWithTimeout(`${openLibraryEndpoint}?${params}`);
  if (!response.ok) return [];

  const data = await response.json();
  return (data.docs || []).map((book) => {
    const language = Array.isArray(book.language) ? book.language[0] : '';
    const publisher = Array.isArray(book.publisher) ? book.publisher[0] : '';
    const year = book.first_publish_year ? String(book.first_publish_year) : '';

    return {
      id: `openlibrary-${book.key}`,
      source: 'Open Library',
      title: book.title || '',
      author: (book.author_name || []).join(', '),
      cover_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
      language,
      languageLabel: languageLabel(language),
      publisher,
      year,
      isbn: Array.isArray(book.isbn) ? book.isbn[0] : '',
      metadataTags: metadataTags({
        year,
        language,
        categories: book.subject,
        publisher,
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
    limit: '8',
    fields: 'key,title,author_name,cover_i,language,publisher,first_publish_year,isbn,subject',
  });

  const response = await fetchWithTimeout(`${openLibraryEndpoint}?${params}`);
  if (!response.ok) return [];

  const data = await response.json();
  return (data.docs || []).map((book) => {
    const language = Array.isArray(book.language) ? book.language[0] : '';
    const publisher = Array.isArray(book.publisher) ? book.publisher[0] : '';
    const year = book.first_publish_year ? String(book.first_publish_year) : '';

    return {
      id: `openlibrary-isbn-${book.key}`,
      source: 'Open Library',
      title: book.title || '',
      author: (book.author_name || []).join(', '),
      cover_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
      language,
      languageLabel: languageLabel(language),
      publisher,
      year,
      isbn: Array.isArray(book.isbn) ? book.isbn[0] : cleanIsbn,
      metadataTags: metadataTags({
        year,
        language,
        categories: book.subject,
        publisher,
      }),
      sourcePriority: -2,
    };
  });
}

function firstIsbn(identifiers = []) {
  return identifiers.find((item) => item.type === 'ISBN_13')?.identifier || identifiers[0]?.identifier || '';
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), providerTimeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
  } finally {
    clearTimeout(timeout);
  }
}

function uniqueResults(results) {
  const seen = new Set();
  return results.filter((book) => {
    if (!book.title) return false;
    const key = `${normalize(book.title)}|${normalize(book.author)}|${book.year || ''}|${book.isbn || ''}`;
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
  let score = index * 0.03 + (book.sourcePriority || 0);

  if (wantedIsbn && normalize(book.isbn).includes(wantedIsbn)) score -= 70;

  if (normalizedTitle === wantedTitle) score -= 100;
  else if (normalizedTitle.startsWith(`${wantedTitle} `) || normalizedTitle.startsWith(wantedTitle)) score -= 68;
  else if (normalizedTitle.includes(` ${wantedTitle} `)) score -= 36;
  else if (normalizedTitle.includes(wantedTitle)) score -= 18;
  else if (normalizedTitle === normalizedQuery) score -= 80;
  else if (normalizedTitle.includes(normalizedQuery)) score -= 12;
  else score += 25;

  const queryWords = wantedTitle.split(' ').filter(Boolean);
  const matchedWords = queryWords.filter((word) => normalizedTitle.split(' ').includes(word)).length;
  score -= matchedWords * 5;

  if (wantedAuthor) {
    if (normalizedAuthor === wantedAuthor) score -= 42;
    else if (normalizedAuthor.includes(wantedAuthor) || wantedAuthor.includes(normalizedAuthor)) score -= 26;
    else {
      const authorWords = wantedAuthor.split(' ').filter((word) => word.length > 2);
      score -= authorWords.filter((word) => normalizedAuthor.includes(word)).length * 8;
    }
  }

  if (book.cover_url) score -= context.coverOnly ? 28 : 7;
  if (book.author) score -= 6;
  if (book.publisher) score -= 2;
  if (book.year) score -= 2;
  if (hasVolumeSignal(wantedTitle) && volumeSignal(normalizedTitle) === volumeSignal(wantedTitle)) score -= 9;
  if (looksTurkish([query, context.title, context.author].filter(Boolean).join(' '))) {
    if (isTurkishLanguage(book.language)) score -= 8;
  } else if (isEnglishLanguage(book.language)) {
    score -= 5;
  } else if (book.language && !isTurkishLanguage(book.language)) {
    score += 3;
  }
  if (normalizedAuthor.includes('victor hugo') && ['sefiller', 'les miserables'].includes(normalizedQuery)) score -= 18;
  if (normalizedTitle === 'les miserables' && normalizedQuery === 'sefiller') score -= 35;
  if (normalizedAuthor.includes('george orwell') && normalizedQuery === '1984') score -= 10;
  if (normalizedAuthor.includes('tolkien') && normalizedQuery === 'the hobbit') score -= 10;
  if (['j r r tolkien', 'jrr tolkien'].includes(normalizedAuthor) && normalizedQuery === 'the hobbit') score -= 14;

  return score;
}

function hasVolumeSignal(value = '') {
  return /\b(\d+|i{1,4}|v|cilt|volume|vol)\b/.test(value);
}

function volumeSignal(value = '') {
  return value.match(/\b(\d+|i{1,4}|v|cilt\s*\d+|volume\s*\d+|vol\s*\d+)\b/)?.[0] || '';
}

function normalize(value = '') {
  return value
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ıİ]/g, 'i')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[üÜ]/g, 'u')
    .replace(/[şŞ]/g, 's')
    .replace(/[öÖ]/g, 'o')
    .replace(/[çÇ]/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function looksTurkish(value) {
  return /[çğıöşüÇĞİÖŞÜ]/.test(value) || ['sefiller', 'tutunamayanlar', 'kurk', 'mantolu', 'madonna', 'seker', 'portakali'].some((word) => normalize(value).includes(word));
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
  return [...new Set([query, normalized, lower].map((variant) => variant.trim()).filter(Boolean))].slice(0, 3);
}

function metadataTags({ year, language, categories = [], publisher = '' }) {
  const tags = [];
  if (/^\d{4}$/.test(year || '')) tags.push(year);
  const label = languageLabel(language);
  if (label) tags.push(label);
  tags.push(...cleanCategories(categories));
  if (publisher && shouldKeepPublisher(publisher)) tags.push(cleanTitleCase(publisher));
  return [...new Set(tags)].slice(0, 8);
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

function shouldKeepPublisher(publisher) {
  const normalized = normalize(publisher);
  return normalized.length > 2 && normalized.length <= 32 && !/\d/.test(normalized);
}

function cleanTitleCase(value = '') {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 4)
    .map((word) => word.charAt(0).toLocaleUpperCase('tr') + word.slice(1))
    .join(' ');
}
