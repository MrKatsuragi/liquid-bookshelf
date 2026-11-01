import { selectedBookMetadata } from './field-adapters.js';
import { normalizeSearchText } from './text.js';

// Cover-only lookups for suggestions that arrived without a cover. Each key is tried once per
// page session, concurrent callers share one request, and callers drop results from stale searches.
const coverCache = new Map();
const inFlight = new Map();
const attempted = new Set();

export function suggestionCoverKey(book = {}) {
  const metadata = selectedBookMetadata(book);
  const isbn = String(metadata.isbn || book.isbn13 || book.isbn10 || '').replace(/[^0-9X]/gi, '').toUpperCase();
  if (isbn) return `isbn:${isbn}`;
  const title = normalizeSearchText(metadata.title);
  if (!title) return '';
  return `title:${title}|author:${normalizeSearchText(metadata.author)}`;
}

export function suggestionHasCover(book = {}) {
  return Boolean(selectedBookMetadata(book).cover_url);
}

export function withEnrichedCover(book, cover) {
  return {
    ...book,
    cover_url: cover.url,
    displayCover: cover.url,
    editionCover: cover.url,
    coverCandidates: [...(book.coverCandidates || []), cover],
  };
}

export async function fetchSuggestionCover(book, { fetcher = fetch } = {}) {
  const key = suggestionCoverKey(book);
  if (!key || suggestionHasCover(book)) return null;
  if (coverCache.has(key)) return coverCache.get(key);
  if (attempted.has(key) && !inFlight.has(key)) return null;

  if (!inFlight.has(key)) {
    attempted.add(key);
    const metadata = selectedBookMetadata(book);
    const params = new URLSearchParams({
      title: metadata.title,
      author: metadata.author,
      isbn13: metadata.isbn || book.isbn13 || '',
      isbn10: book.isbn10 || metadata.isbn || '',
    });
    inFlight.set(key, fetcher(`/api/book-cover?${params}`)
      .then(async (response) => {
        if (!response.ok) return null;
        const payload = await response.json();
        return payload.cover?.url ? payload.cover : null;
      })
      .catch(() => null)
      .then((cover) => {
        if (cover) coverCache.set(key, cover);
        return cover;
      })
      .finally(() => inFlight.delete(key)));
  }
  return inFlight.get(key);
}

// Looks up covers for the top results only, at most `concurrency` requests at once.
// `isCurrent` lets the caller discard answers that belong to an outdated search.
export async function enrichSuggestionCovers(results, { isCurrent = () => true, onCover, limit = 5, concurrency = 3, fetcher } = {}) {
  const candidates = (results || []).slice(0, limit).filter((book) => !suggestionHasCover(book));
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < candidates.length) {
      if (!isCurrent()) return;
      const book = candidates[nextIndex++];
      const cover = await fetchSuggestionCover(book, { fetcher });
      if (cover && isCurrent()) onCover?.(book, cover);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, worker));
}
