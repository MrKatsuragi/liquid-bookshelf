import { isbnParts, normalizeIsbn } from './isbn.js';
import { cleanText, normalizeSearchText, safeCoverUrl, tokenSimilarity } from './text.js';

const endpoint = 'https://www.googleapis.com/books/v1/volumes';

export async function findGoogleBooksCover({ isbn13 = '', isbn10 = '', title = '', author = '' } = {}, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const requestedIsbns = [isbn13, isbn10]
    .map((value) => isbnParts(value))
    .filter((value) => value.valid)
    .flatMap((value) => [value.isbn13, value.isbn10])
    .filter(Boolean);

  for (const isbn of [...new Set(requestedIsbns)]) {
    const result = await fetchGoogleVolumes(`isbn:${isbn}`, fetchImpl);
    if (result.status === 429 || result.status >= 500 || result.status === 0) return null;
    const exactMatch = (result.items || []).find((volume) => volumeHasIsbn(volume, requestedIsbns));
    const cover = coverFromVolume(exactMatch);
    if (cover) return { ...cover, source: 'google-books-cover' };
  }

  if (requestedIsbns.length > 0 || !cleanText(title)) return null;

  const query = `intitle:"${cleanText(title)}"${cleanText(author) ? ` inauthor:"${cleanText(author)}"` : ''}`;
  const result = await fetchGoogleVolumes(query, fetchImpl);
  if (result.status === 429 || result.status >= 500 || result.status === 0) return null;
  const match = (result.items || [])
    .map((volume) => ({ volume, score: titleAuthorMatchScore(volume, title, author) }))
    .filter(({ score }) => score >= (author ? 0.72 : 0.58))
    .sort((left, right) => right.score - left.score)
    .map(({ volume }) => volume)
    .find((volume) => coverFromVolume(volume));
  const cover = coverFromVolume(match);
  return cover ? { ...cover, source: 'google-books-cover' } : null;
}

async function fetchGoogleVolumes(query, fetchImpl) {
  const params = new URLSearchParams({ q: query, maxResults: '10', printType: 'books' });
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) params.set('key', apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4200);
  try {
    const response = await fetchImpl(`${endpoint}?${params}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) return { items: [], status: response.status };
    const payload = await response.json();
    return { items: Array.isArray(payload.items) ? payload.items : [], status: response.status };
  } catch {
    return { items: [], status: 0 };
  } finally {
    clearTimeout(timeout);
  }
}

function volumeHasIsbn(volume, requestedIsbns) {
  const identifiers = volume?.volumeInfo?.industryIdentifiers || [];
  return identifiers.some((identifier) => requestedIsbns.includes(normalizeIsbn(identifier.identifier)));
}

function coverFromVolume(volume) {
  const imageLinks = volume?.volumeInfo?.imageLinks || {};
  const url = [imageLinks.extraLarge, imageLinks.large, imageLinks.medium, imageLinks.thumbnail, imageLinks.smallThumbnail]
    .map(safeCoverUrl)
    .find(Boolean);
  return url ? { url } : null;
}

function titleAuthorMatchScore(volume, title, author) {
  const info = volume?.volumeInfo || {};
  const titleScore = tokenSimilarity(title, info.title || '');
  if (!author) return titleScore;
  const authors = Array.isArray(info.authors) ? info.authors : [];
  const authorScore = Math.max(0, ...authors.map((candidate) => tokenSimilarity(author, candidate)));
  return titleScore * 0.62 + authorScore * 0.38;
}
