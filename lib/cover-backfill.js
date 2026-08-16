import { normalizeIsbn } from './book-search/isbn.js';
import { normalizeSearchText, tokenSimilarity } from './book-search/text.js';
import { normalizeExternalCoverUrl, selectedExternalCover } from './cover-persistence.js';

export const BACKFILL_FAILURE_CODES = {
  NO_SAFE_COVER: 'NO_SAFE_COVER',
  PROVIDER_FAILURE: 'PROVIDER_FAILURE',
  PROVIDER_RATE_LIMITED: 'PROVIDER_RATE_LIMITED',
  CONCURRENTLY_REPAIRED: 'CONCURRENTLY_REPAIRED',
};

const trustedCoverHosts = new Set([
  'covers.openlibrary.org',
  'books.google.com',
  'books.googleusercontent.com',
  'images.google.com',
]);

export function isEligibleCoverlessBook(book = {}) {
  return !String(book.cover_url || '').trim() && !String(book.cover_path || '').trim();
}

export function isTrustedBackfillUrl(value = '') {
  const normalized = normalizeExternalCoverUrl(value);
  if (!normalized) return false;
  try {
    return trustedCoverHosts.has(new URL(normalized).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function chooseBackfillCandidate(book = {}, records = []) {
  const bookIsbn = normalizeIsbn(book.isbn || '');
  const bookTitle = normalizeSearchText(book.title || '');
  const bookAuthor = normalizeSearchText(book.author || '');
  const bookLanguage = normalizeSearchText(book.language || '');
  const candidates = records
    .map((record, index) => {
      const coverUrl = selectedExternalCover(record);
      if (!isTrustedBackfillUrl(coverUrl)) return null;
      const candidateIsbn = normalizeIsbn(record.isbn13 || record.isbn10 || record.isbn || '');
      const title = normalizeSearchText(record.title || record.displayTitle || '');
      const author = normalizeSearchText(record.author || record.displayAuthor || record.authors?.join?.(', ') || '');
      const language = normalizeSearchText(record.language || record.displayLanguage || '');
      const exactIsbn = Boolean(bookIsbn && candidateIsbn && bookIsbn === candidateIsbn);
      const titleScore = tokenSimilarity(bookTitle, title);
      const authorScore = bookAuthor && author ? tokenSimilarity(bookAuthor, author) : 0;
      const languageMatch = Boolean(bookLanguage && language && bookLanguage === language);
      const strongTitleAuthor = titleScore >= 0.62 && (!bookAuthor || authorScore >= 0.45);
      if (!exactIsbn && !strongTitleAuthor) return null;
      return {
        coverUrl,
        title: record.title || record.displayTitle || '',
        author: record.author || record.displayAuthor || '',
        isbn: candidateIsbn,
        language: record.language || record.displayLanguage || '',
        publisher: record.publisher || record.displayPublisher || '',
        year: record.publicationYear || record.year || '',
        source: record.source || record.editionSource || 'Unknown provider',
        matchType: exactIsbn ? 'exact_isbn' : 'title_author',
        score: (exactIsbn ? 1000 : 0) + titleScore * 100 + authorScore * 80 + (languageMatch ? 25 : 0) - index * 0.01,
      };
    })
    .filter(Boolean)
    .sort((left, right) => right.score - left.score);
  return candidates[0] || null;
}

export function createBackfillContext(book = {}) {
  const isbn = normalizeIsbn(book.isbn || '');
  const query = [book.title, book.author].filter(Boolean).join(' ').trim();
  return {
    query,
    title: book.title || '',
    author: book.author || '',
    isbn,
    isbn10: isbn.length === 10 ? isbn : '',
    isbn13: isbn.length === 13 ? isbn : '',
    mode: 'fast',
    languageFilter: 'all',
    uiLocale: 'en',
    coverOnly: true,
    variants: [query],
    providerVariants: [query],
    intent: null,
  };
}

export async function resolveBackfillCover(book, { providers = [], providerState = {} } = {}) {
  const context = createBackfillContext(book);
  const isbn = normalizeIsbn(book.isbn || '');
  const records = [];
  const outcomes = [];

  for (const provider of providers) {
    if (provider.id === 'google-books' && Number(providerState.googleCooldownUntil || 0) > Date.now()) {
      outcomes.push({ provider: provider.label, status: 429, skipped: true, error: 'provider cooldown' });
      continue;
    }
    try {
      const result = isbn && provider.lookupISBN
        ? await provider.lookupISBN(isbn, context)
        : provider.search
          ? await provider.search(context)
          : { records: [], status: 0, error: 'lookup unavailable' };
      const providerRecords = Array.isArray(result?.records) ? result.records : [];
      records.push(...providerRecords.map((record) => ({ ...record, source: record.source || provider.label })));
      outcomes.push({ provider: provider.label, status: result?.status || 0, records: providerRecords.length, error: result?.error || '' });
      if (result?.status === 429 && provider.id === 'google-books') {
        providerState.googleCooldownUntil = Date.now() + 30_000;
      }
    } catch (error) {
      const status = Number(error?.status || error?.statusCode || 0);
      outcomes.push({ provider: provider.label, status, records: 0, error: error?.name || 'provider failure' });
      if (status === 429 && provider.id === 'google-books') providerState.googleCooldownUntil = Date.now() + 30_000;
    }
  }

  const candidate = chooseBackfillCandidate(book, records);
  const providerFailures = outcomes.filter((outcome) => outcome.error || outcome.status >= 400);
  return {
    candidate,
    outcomes,
    failureCode: candidate
      ? ''
      : providerFailures.length > 0
        ? BACKFILL_FAILURE_CODES.PROVIDER_FAILURE
        : BACKFILL_FAILURE_CODES.NO_SAFE_COVER,
    matchType: candidate?.matchType || '',
  };
}

export function summarizeBackfill(results = []) {
  return {
    eligible: results.length,
    exactIsbnMatches: results.filter((result) => result.matchType === 'exact_isbn').length,
    titleAuthorMatches: results.filter((result) => result.matchType === 'title_author').length,
    noSafeCover: results.filter((result) => result.failureCode === BACKFILL_FAILURE_CODES.NO_SAFE_COVER).length,
    providerFailures: results.filter((result) => result.failureCode === BACKFILL_FAILURE_CODES.PROVIDER_FAILURE).length,
    rateLimited: results.filter((result) => result.outcomes?.some((outcome) => outcome.status === 429)).length,
  };
}
