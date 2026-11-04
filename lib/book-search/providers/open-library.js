import { normalizeCandidate } from '../candidates.js';
import { buildFieldQuery } from '../field-query.js';
import { isbnParts } from '../isbn.js';
import { inferSeriesPosition } from '../query.js';
import { cleanText, normalizeLanguage, yearFromDate } from '../text.js';
import { fetchWithTimeout, providerResult } from './http.js';

const endpoint = 'https://openlibrary.org/search.json';
const providerName = 'Open Library';
const userAgent = `LiquidBookshelf/3.0 (https://github.com/MrKatsuragi/liquid-bookshelf; ${process.env.OPEN_LIBRARY_CONTACT || 'contact via GitHub'})`;
const fields = [
  'key', 'title', 'author_name', 'first_publish_year', 'language', 'publisher', 'cover_i',
  'subject', 'edition_count', 'number_of_pages_median', 'editions', 'editions.key', 'editions.title',
  'editions.subtitle', 'editions.language', 'editions.isbn', 'editions.publisher',
  'editions.publish_date', 'editions.cover_i', 'editions.number_of_pages',
].join(',');

export const openLibraryProvider = {
  id: 'open-library',
  label: providerName,
  async search(context) {
    const startedAt = Date.now();
    const variants = context.providerVariants || context.variants;
    const primaryVariant = variants[0] || context.query;
    const primary = await fetchSearchPage(primaryVariant, context, {
      limit: 30,
      offset: 0,
      expandEditions: context.mode === 'deep',
    });
    const pages = [primary];
    let rejected = false;
    if (primary.status === 200 || explicitLanguageQuery(context)) {
      const languageFollowUp = explicitLanguageQuery(context)
        ? [{ query: primaryVariant, language: explicitLanguageQuery(context), limit: context.mode === 'deep' ? 24 : 16, offset: 0 }]
        : [];
      const followUps = context.mode === 'deep'
        ? [
            ...variants.slice(1, 5).map((variant) => ({ query: variant, limit: 16, offset: 0 })),
            { query: primaryVariant, limit: 20, offset: 30 },
            ...languageFollowUp,
          ]
        : primary.records.length < 8 && variants[1]
          ? [{ query: variants[1], limit: 12, offset: 0 }, ...languageFollowUp]
          : languageFollowUp;
      const settled = await Promise.allSettled(
        followUps.map((request) => fetchSearchPage(request.query, context, request)),
      );
      pages.push(...settled.filter((result) => result.status === 'fulfilled').map((result) => result.value));
      rejected = settled.some((result) => result.status === 'rejected');
    }
    const status = pages.some((page) => page.status === 200) ? 200 : (pages[0]?.status || 0);
    return providerResult(providerName, pages.flatMap((page) => page.records), startedAt, {
      status,
      totalAvailable: Math.max(0, ...pages.map((page) => page.totalAvailable || 0)),
      error: rejected ? 'partial provider failure' : (status !== 200 ? `http ${status}` : ''),
    });
  },
  async lookupISBN(isbn, context) {
    const startedAt = Date.now();
    const page = await fetchSearchPage(`isbn:${isbn}`, context, { limit: 10, offset: 0, literalQuery: true });
    return providerResult(providerName, page.records, startedAt, {
      status: page.status,
      totalAvailable: page.totalAvailable,
    });
  },
  async lookupIdentifier(identifier, context) {
    const startedAt = Date.now();
    const page = await fetchSearchPage(identifier, context, { limit: 12, offset: 0, literalQuery: true });
    return providerResult(providerName, page.records, startedAt, {
      status: page.status,
      totalAvailable: page.totalAvailable,
    });
  },
};

async function fetchSearchPage(query, context, {
  limit,
  offset,
  literalQuery = false,
  expandEditions = false,
  language = '',
}) {
  const params = new URLSearchParams({
    // The language clause is added after the field query so it is not read as title words.
    q: [!literalQuery && context.field ? buildFieldQuery(context.field, query) : query, language && `language:${language}`].filter(Boolean).join(' '),
    fields,
    limit: String(limit),
    offset: String(offset),
  });
  // All mode must keep the provider pool broad; explicit modes still use
  // Open Library's language preference to improve discovery before filtering.
  if (context.languageFilter !== 'all') {
    params.set('lang', context.preferredSearchLanguage || context.uiLocale);
  }
  const response = await fetchWithTimeout(`${endpoint}?${params}`, {
    timeoutMs: 7000,
    headers: { Accept: 'application/json', 'User-Agent': userAgent },
  });
  if (!response.ok) return { records: [], status: response.status, totalAvailable: 0 };
  const payload = await response.json();
  const works = payload.docs || [];
  const records = works.flatMap((work, index) => normalizeWorkAndEdition(work, context, offset + index));
  if (expandEditions) {
    const expanded = await Promise.allSettled(
      works.filter((work) => work.key && Number(work.editions?.numFound || 0) > 1)
        .slice(0, 3)
        .map((work, index) => fetchWorkEditions(work, context, offset + index * 60)),
    );
    records.push(...expanded
      .filter((result) => result.status === 'fulfilled')
      .flatMap((result) => result.value));
  }
  return {
    records,
    status: response.status,
    totalAvailable: Number(payload.numFound || payload.num_found || 0),
  };
}

function explicitLanguageQuery(context) {
  return {
    tr: 'tur',
    en: 'eng',
    de: 'ger',
  }[context.languageFilter] || '';
}

function normalizeWorkAndEdition(work, context, providerRank) {
  const editions = work.editions?.docs || [];
  if (editions.length > 0) {
    return editions.map((edition, editionIndex) => normalizeOpenLibraryEdition(work, edition, context, providerRank + editionIndex));
  }
  return [normalizeOpenLibraryWork(work, context, providerRank)];
}

export function normalizeOpenLibraryEdition(work, edition, context, providerRank) {
  const isbn = firstValidIsbn([
    ...(edition.isbn || []),
    ...(edition.isbn_13 || []),
    ...(edition.isbn_10 || []),
  ]);
  const title = cleanText(edition.title || work.title || '');
  const editionAuthors = asArray(edition.author_name);
  const workAuthors = asArray(work.author_name);
  const coverId = firstValue(edition.cover_i) || firstValue(edition.covers) || firstValue(work.cover_i);
  const publishedDate = firstValue(edition.publish_date);
  return normalizeCandidate({
    id: `openlibrary:${stripOlKey(edition.key) || isbn.normalized || providerRank}`,
    workKey: `openlibrary:${stripOlKey(work.key)}`,
    source: 'Open Library Edition',
    title,
    subtitle: edition.subtitle,
    authors: editionAuthors.length
      ? editionAuthors
      : workAuthors.length
        ? workAuthors
        : [context.intent?.author].filter(Boolean),
    series: inferSeries(work, context, title),
    seriesPosition: inferSeriesPosition(`${title} ${edition.subtitle || ''}`),
    language: editionLanguage(edition),
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    publisher: firstValue(edition.publisher) || firstValue(edition.publishers) || firstValue(work.publisher),
    publishedDate,
    publicationYear: yearFromDate(publishedDate || work.first_publish_year),
    pageCount: firstValue(edition.number_of_pages) || work.number_of_pages_median,
    categories: work.subject || [],
    categoriesFromWork: true,
    coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '',
    sourceIds: {
      openLibraryWork: stripOlKey(work.key),
      openLibraryEdition: stripOlKey(edition.key),
    },
    providerRank,
    confidence: 7,
    popularitySignals: { editionCount: Number(work.edition_count || work.editions?.numFound || 0) || 0 },
  });
}

async function fetchWorkEditions(work, context, providerRank) {
  const workId = stripOlKey(work.key);
  if (!workId) return [];
  const response = await fetchWithTimeout(
    `https://openlibrary.org/works/${encodeURIComponent(workId)}/editions.json?limit=50`,
    { timeoutMs: 7000, headers: { Accept: 'application/json', 'User-Agent': userAgent } },
  );
  if (!response.ok) return [];
  const payload = await response.json();
  return (payload.entries || []).map((edition, index) =>
    normalizeOpenLibraryEdition(work, edition, context, providerRank + index),
  ).filter(Boolean);
}

export function normalizeOpenLibraryWork(work, context, providerRank) {
  const title = cleanText(work.title || '');
  const coverId = firstValue(work.cover_i);
  return normalizeCandidate({
    id: `openlibrary-work:${stripOlKey(work.key) || providerRank}`,
    workKey: `openlibrary:${stripOlKey(work.key)}`,
    source: 'Open Library Work',
    title,
    authors: work.author_name || [],
    series: inferSeries(work, context, title),
    language: normalizeLanguage(firstValue(work.language)),
    publisher: firstValue(work.publisher),
    publicationYear: yearFromDate(work.first_publish_year),
    pageCount: work.number_of_pages_median,
    categories: work.subject || [],
    categoriesFromWork: true,
    coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '',
    sourceIds: { openLibraryWork: stripOlKey(work.key) },
    providerRank: providerRank + 20,
    confidence: 3,
    popularitySignals: { editionCount: Number(work.edition_count || 0) || 0 },
  });
}

function firstValidIsbn(values = []) {
  for (const value of Array.isArray(values) ? values : [values]) {
    const isbn = isbnParts(value);
    if (isbn.valid) return isbn;
  }
  return isbnParts('');
}

function firstValue(value) {
  return Array.isArray(value) ? value.find(Boolean) : value;
}

function asArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  return value ? [value] : [];
}

function editionLanguage(edition) {
  const direct = firstValue(edition.language);
  const linked = firstValue(edition.languages);
  const value = direct || linked?.key || linked || '';
  return normalizeLanguage(String(value).split('/').filter(Boolean).at(-1) || '');
}

function stripOlKey(value = '') {
  return String(value || '').split('/').filter(Boolean).at(-1) || '';
}

function inferSeries(work, context, title) {
  if (!context.intent?.series) return '';
  const haystack = `${title} ${(work.subject || []).join(' ')}`.toLocaleLowerCase();
  return context.intent.aliases.some((alias) => haystack.includes(alias.toLocaleLowerCase())) ? context.intent.series : '';
}
