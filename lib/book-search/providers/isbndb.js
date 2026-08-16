import { normalizeCandidate } from '../candidates.js';
import { isbnParts } from '../isbn.js';
import { inferSeriesPosition } from '../query.js';
import { cleanText, normalizeLanguage, yearFromDate } from '../text.js';
import { fetchWithTimeout, providerResult } from './http.js';

const endpoint = 'https://api2.isbndb.com/books';
const providerName = 'ISBNdb';

export const isbnDbProvider = {
  id: 'isbndb',
  label: providerName,
  shouldSearch() {
    return Boolean(process.env.ISBNDB_API_KEY?.trim());
  },
  async search(context) {
    if (!process.env.ISBNDB_API_KEY?.trim()) return providerResult(providerName, [], Date.now(), { status: 0, error: 'not configured', disabled: true });
    const startedAt = Date.now();
    const variants = (context.providerVariants || context.variants).slice(0, context.mode === 'deep' ? 4 : 2);
    const settled = await Promise.allSettled(variants.map((variant) => fetchBooks(variant, context, 1)));
    const pages = settled.filter((result) => result.status === 'fulfilled').map((result) => result.value);
    const rejected = settled.some((result) => result.status === 'rejected');
    const status = pages.find((page) => page.status === 200)?.status || pages[0]?.status || 0;
    return providerResult(providerName, pages.flatMap((page) => page.records), startedAt, {
      status,
      totalAvailable: Math.max(0, ...pages.map((page) => page.totalAvailable || 0)),
      error: rejected ? 'partial provider failure' : status !== 200 ? `http ${status}` : '',
    });
  },
  async lookupISBN(isbn, context) {
    if (!process.env.ISBNDB_API_KEY?.trim()) return providerResult(providerName, [], Date.now(), { status: 0, error: 'not configured', disabled: true });
    const page = await fetchBooks(isbn, context, 0);
    return providerResult(providerName, page.records, page.startedAt, { status: page.status, totalAvailable: page.totalAvailable });
  },
};

async function fetchBooks(query, context, page) {
  const response = await fetchWithTimeout(`${endpoint}/${encodeURIComponent(query)}?page=${page}&pageSize=${context.mode === 'deep' ? 40 : 20}`, {
    timeoutMs: 3600,
    headers: { Accept: 'application/json', 'X-API-Key': process.env.ISBNDB_API_KEY.trim() },
  });
  if (!response.ok) return { records: [], status: response.status, totalAvailable: 0, startedAt: Date.now() };
  const payload = await response.json();
  return {
    startedAt: Date.now(),
    status: response.status,
    totalAvailable: Number(payload.total || payload.totalBooks || 0),
    records: (payload.books || []).map((book, index) => normalizeIsbnDbBook(book, context, index)),
  };
}

function normalizeIsbnDbBook(book, context, providerRank) {
  const isbn = isbnParts(book.isbn13 || book.isbn || book.isbn10 || '');
  return normalizeCandidate({
    id: `isbndb:${isbn.normalized || providerRank}`,
    source: providerName,
    title: cleanText(book.title || ''),
    authors: Array.isArray(book.authors) ? book.authors : [book.author].filter(Boolean),
    series: context.intent?.series || '',
    seriesPosition: inferSeriesPosition(book.title || ''),
    language: normalizeLanguage(book.language),
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    publisher: book.publisher,
    publishedDate: book.date_published || book.publish_date,
    publicationYear: yearFromDate(book.date_published || book.publish_date),
    coverUrl: book.image || book.cover || '',
    sourceIds: { isbnDb: isbn.normalized || String(book.isbn || '') },
    providerRank,
    confidence: 7,
  });
}
