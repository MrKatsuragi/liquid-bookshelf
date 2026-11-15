import { isbnParts } from '../book-search/isbn.js';
import { normalizeSearchText } from '../book-search/text.js';

export function canonicalBook(book = {}, {
  allowMetadata = true
} = {}) {
  const parts = isbnParts(book.isbn13 || book.isbn || book.editionISBN || book.isbn10 || '');
  const ids = book.sourceIds || {};
  const provider = ids.openLibraryEdition ? ['openlibrary', ids.openLibraryEdition] : ids.googleBooks ? ['google', ids.googleBooks] : ids.dnb ? ['dnb', ids.dnb] : null;
  const title = String(book.title || '').trim().slice(0, 300);
  const author = String(book.author || '').trim().slice(0, 300);
  const metadata = [title, author, book.publisher, book.language, book.publication_year || book.year, book.media_type || book.mediaType || 'book', book.series, book.issue_number].map(normalizeSearchText);
  const fallback = allowMetadata && metadata[0] && metadata[1] && metadata[2] && metadata[3] && metadata[4] ? `metadata:${metadata.map(encodeURIComponent).join(':')}` : '';
  const key = parts.valid ? `isbn13:${parts.isbn13}` : provider ? `provider:${provider[0]}:${provider[1]}` : fallback;
  if (!key) return null;
  return {
    canonical_key: key,
    isbn13: parts.isbn13 || null,
    isbn10: parts.isbn10 || null,
    title,
    author,
    publisher: String(book.publisher || '').slice(0, 200),
    language: String(book.language || '').slice(0, 30),
    provider_identifiers: provider ? {
      [provider[0]]: String(provider[1])
    } : {},
    sourceIds: ids,
    publication_year: String(book.publication_year || book.year || ''),
    media_type: book.media_type || book.mediaType || 'book',
    series: book.series || '',
    issue_number: book.issue_number || '',
    approximate: key.startsWith('metadata:')
  };
}

// A stored star rating: 0.5..5 in half steps.

export function validStarRating(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.5 && value <= 5 && Number.isInteger(value * 2);
}

// A rating request: a star rating, or exactly 0 to clear the user's rating.

export function validRating(value) {
  return value === 0 || validStarRating(value);
}

export function ratingSummary(rows = []) {
  const ratings = rows.map(row => Number(row.rating)).filter(validStarRating);
  return {
    count: ratings.length,
    average: ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null
  };
}

// Summary after the viewer changes their rating from `previous` to `next` (0/null clears it),

// shown immediately while the server saves.

export function summaryAfterRating(summary, next, previous = null) {
  if (!summary) return summary;
  const count = Number(summary.count) || 0;
  const total = (Number(summary.average) || 0) * count;
  const nextCount = count - (previous ? 1 : 0) + (next ? 1 : 0);
  const nextTotal = total - (previous || 0) + (next || 0);
  return {
    count: nextCount,
    average: nextCount > 0 ? nextTotal / nextCount : null
  };
}

export function safePublicProfile(profile = {}) {
  return {
    username: String(profile.username || 'Reader').slice(0, 80),
    avatarId: String(profile.profile_avatar_id || '').slice(0, 80)
  };
}

export function previewDemoAllowed({
  vercelEnv,
  nodeEnv,
  hostname = ''
}) {
  const host = hostname.toLowerCase();
  if (['liquidbookshelf.com', 'www.liquidbookshelf.com', 'liquid-bookshelf.vercel.app'].includes(host)) return false;
  // Production's team aliases: liquid-bookshelf-<team>-projects and the main-branch alias.
  if (/^liquid-bookshelf-(?:git-main-)?[a-z0-9]+-[a-z0-9]+-projects\.vercel\.app$/.test(host)) return false;
  return vercelEnv === 'preview' || (!vercelEnv && nodeEnv === 'development' && ['localhost', '127.0.0.1'].includes(hostname));
}
