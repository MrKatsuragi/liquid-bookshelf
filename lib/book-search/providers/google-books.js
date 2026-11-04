import { normalizeCandidate } from '../candidates.js';
import { isbnParts } from '../isbn.js';
import { inferSeriesPosition } from '../query.js';
import { cleanText, normalizeLanguage, yearFromDate } from '../text.js';
import { fetchWithTimeout, providerResult } from './http.js';

const endpoint = 'https://www.googleapis.com/books/v1/volumes';
const providerName = 'Google Books';

export const googleBooksProvider = {
  id: 'google-books',
  label: providerName,
  async search(context) {
    const startedAt = Date.now();
    const variants = context.providerVariants || context.variants;
    const primaryVariant = variants[0] || context.query;
    const primary = await fetchGooglePage(primaryVariant, context, {
      startIndex: 0,
      maxResults: context.mode === 'deep' ? 30 : 20,
    });
    const pages = [primary];
    let rejected = false;

    // A rate-limited first response is a signal to stop, not to fan out more requests.
    if (primary.status === 200) {
      const followUps = context.mode === 'deep'
        ? [
            ...variants.slice(1, 5).map((variant) => ({ query: variant, startIndex: 0, maxResults: 20 })),
            { query: primaryVariant, startIndex: 30, maxResults: 20 },
          ]
        : primary.records.length < 8 && variants[1]
          ? [{ query: variants[1], startIndex: 0, maxResults: 12 }]
          : [];
      const settled = await Promise.allSettled(
        followUps.map((request) => fetchGooglePage(request.query, context, request)),
      );
      pages.push(...settled.filter((result) => result.status === 'fulfilled').map((result) => result.value));
      rejected = settled.some((result) => result.status === 'rejected');
    }
    const records = pages.flatMap((page) => page.records);
    const status = pages.some((page) => page.status === 200) ? 200 : (pages[0]?.status || 0);
    return providerResult(providerName, records, startedAt, {
      status,
      totalAvailable: Math.max(0, ...pages.map((page) => page.totalAvailable || 0)),
      error: rejected ? 'partial provider failure' : (status !== 200 ? `http ${status}` : ''),
    });
  },
  async lookupISBN(isbn, context) {
    const startedAt = Date.now();
    const page = await fetchGooglePage(`isbn:${isbn}`, context, { startIndex: 0, maxResults: 12 });
    return providerResult(providerName, page.records, startedAt, {
      status: page.status,
      totalAvailable: page.totalAvailable,
    });
  },
  async lookupIdentifier(identifier, context) {
    const startedAt = Date.now();
    const page = await fetchGooglePage(identifier, context, { startIndex: 0, maxResults: 12 });
    return providerResult(providerName, page.records, startedAt, {
      status: page.status,
      totalAvailable: page.totalAvailable,
    });
  },
};

async function fetchGooglePage(query, context, { startIndex, maxResults }) {
  const params = new URLSearchParams({
    q: context.field ? `${context.field === 'author' ? 'inauthor' : 'intitle'}:${query.replace(/["\\]/g, '')}` : query,
    startIndex: String(startIndex),
    maxResults: String(Math.min(maxResults, 40)),
    orderBy: 'relevance',
    printType: 'books',
  });
  // Only the language-targeted follow-up sets a filter; the shared pool stays all-language.
  if (['tr', 'en', 'de'].includes(context.languageFilter)) params.set('langRestrict', context.languageFilter);
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) params.set('key', apiKey);
  const response = await fetchWithTimeout(`${endpoint}?${params}`, { timeoutMs: 3200 });
  if (!response.ok) return { records: [], status: response.status, totalAvailable: 0 };
  const payload = await response.json();
  return {
    records: (payload.items || []).map((volume, index) => normalizeGoogleVolume(volume, context, startIndex + index)),
    status: response.status,
    totalAvailable: Number(payload.totalItems || 0),
  };
}

export function normalizeGoogleVolume(volume, context, providerRank) {
  const info = volume.volumeInfo || {};
  const identifiers = Object.fromEntries(
    (info.industryIdentifiers || []).map((identifier) => [identifier.type, identifier.identifier]),
  );
  const isbn = isbnParts(identifiers.ISBN_13 || identifiers.ISBN_10 || '');
  const coverUrls = {
    small: secureUrl(info.imageLinks?.small || info.imageLinks?.smallThumbnail),
    medium: secureUrl(info.imageLinks?.medium || info.imageLinks?.small || info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail),
    large: secureUrl(info.imageLinks?.extraLarge || info.imageLinks?.large || info.imageLinks?.medium || info.imageLinks?.small || info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail),
  };
  const title = cleanText(info.title || '');
  const series = context.intent && context.intent.aliases.some((alias) =>
    title.toLocaleLowerCase().includes(alias.toLocaleLowerCase()),
  ) ? context.intent.series : '';

  return normalizeCandidate({
    id: `google:${volume.id}`,
    source: providerName,
    title,
    subtitle: info.subtitle,
    authors: info.authors || [],
    series,
    seriesPosition: inferSeriesPosition(`${title} ${info.subtitle || ''}`),
    language: normalizeLanguage(info.language),
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    publisher: info.publisher,
    publishedDate: info.publishedDate,
    publicationYear: yearFromDate(info.publishedDate),
    description: info.description,
    pageCount: info.pageCount,
    categories: info.categories || [],
    coverUrl: coverUrls.large,
    coverUrls,
    sourceIds: { googleBooks: volume.id },
    providerRank,
    confidence: 6,
    popularitySignals: {
      ratingsCount: Number(info.ratingsCount || 0) || 0,
      averageRating: Number(info.averageRating || 0) || 0,
    },
  });
}

function secureUrl(value = '') {
  return String(value || '').replace(/^http:/, 'https:');
}
