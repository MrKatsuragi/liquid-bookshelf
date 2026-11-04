import { isbnParts } from './book-search/isbn.js';

const dayMs = 24 * 60 * 60 * 1000;

// "2026-10-21" or "2026-10" → time at the start of that day/month; years alone are too vague.
export function releaseTime(publishedDate = '') {
  const match = String(publishedDate).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3] || 1)) : NaN;
}

function hash(value) {
  let result = 2166136261;
  for (const character of String(value)) { result ^= character.codePointAt(0); result = Math.imul(result, 16777619); }
  return result >>> 0;
}

// A new release for the feed: released in the last 31 days (not in the future), in the
// requested language, with a title, an author and a cover. Stable for the given day.
export function pickHotTopic(items = [], { language, today = new Date(), dateKey = '' } = {}) {
  const now = today.getTime();
  const candidates = items.map((item) => ({ id: item.id, info: item.volumeInfo || {} })).filter(({ id, info }) => {
    const released = releaseTime(info.publishedDate);
    const cover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
    return id && info.title && info.authors?.length && cover && (!info.language || info.language === language)
      && Number.isFinite(released) && released <= now && now - released <= 31 * dayMs;
  });
  if (!candidates.length) return null;
  const { id, info } = candidates.sort((a, b) => hash(`${dateKey}:${a.id}`) - hash(`${dateKey}:${b.id}`))[0];
  const isbn = (info.industryIdentifiers || []).map((entry) => isbnParts(entry.identifier || '')).find((parts) => parts.valid);
  const cover = (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail).replace(/^http:/, 'https:');
  return {
    id: `hot-${language}-${id}`,
    external: true,
    hotLanguage: language,
    title: [info.title, info.subtitle].filter(Boolean).join(': ').slice(0, 300),
    author: info.authors.join(', ').slice(0, 300),
    publisher: info.publisher || '',
    language,
    publication_year: String(info.publishedDate).slice(0, 4),
    isbn: isbn?.isbn13 || isbn?.isbn10 || '',
    cover_url: cover,
    description: String(info.description || '').replace(/<[^>]+>/g, '').slice(0, 1500),
    is_read: false,
    status: 'owned',
  };
}
