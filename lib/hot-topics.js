import { isbnParts } from './book-search/isbn.js';

const dayMs = 24 * 60 * 60 * 1000;

// "2026-10-21", "2026-10-21T00:00:00+01:00" or "2026-10" → start of that day/month;
// years alone are too vague.
export function releaseTime(publishedDate = '') {
  const match = String(publishedDate).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?(?:T[\d:.+-]*Z?)?$/);
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3] || 1)) : NaN;
}

function hash(value) {
  let result = 2166136261;
  for (const character of String(value)) { result ^= character.codePointAt(0); result = Math.imul(result, 16777619); }
  return result >>> 0;
}

// Google's catalogue lags for some languages, so the newest window that has a book wins:
// the last month first, then three, then six months.
export const hotWindows = [31, 92, 183];

// A new release for the feed: released recently (not in the future), in the requested
// language, with a title and a cover. Stable for the given day.
export function pickHotTopic(items = [], { language, today = new Date(), dateKey = '' } = {}) {
  const now = today.getTime();
  const usable = items.map((item) => ({ id: item.id, info: item.volumeInfo || {} })).filter(({ id, info }) => {
    const released = releaseTime(info.publishedDate);
    const cover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
    return id && info.title && cover && (!info.language || info.language === language) && Number.isFinite(released) && released <= now;
  });
  const windowDays = hotWindows.find((days) => usable.some(({ info }) => now - releaseTime(info.publishedDate) <= days * dayMs));
  if (!windowDays) return null;
  const candidates = usable.filter(({ info }) => now - releaseTime(info.publishedDate) <= windowDays * dayMs);
  const { id, info } = candidates.sort((a, b) => hash(`${dateKey}:${a.id}`) - hash(`${dateKey}:${b.id}`))[0];
  const isbn = (info.industryIdentifiers || []).map((entry) => isbnParts(entry.identifier || '')).find((parts) => parts.valid);
  const cover = (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail).replace(/^http:/, 'https:');
  return {
    id: `hot-${language}-${id}`,
    external: true,
    hotLanguage: language,
    title: [info.title, info.subtitle].filter(Boolean).join(': ').slice(0, 300),
    author: (info.authors || []).join(', ').slice(0, 300),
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

// A popular recent book from Open Library's search (sorted by how many readers want it):
// one of the top few, rotating by day, shown as the edition in the requested language.
export function pickOpenLibraryHot(docs = [], { language, dateKey = '', top = 5 } = {}) {
  const candidates = docs.map((work) => ({ work, edition: work.editions?.docs?.[0] || {} }))
    // Spam listings stuff titles with "|" separators and run long; real titles do neither.
    .filter(({ work, edition }) => { const title = String(edition.title || work.title || ''); return work.key && title && title.length <= 120 && !title.includes('|') && (edition.cover_i || work.cover_i) && work.author_name?.length; })
    .slice(0, top);
  if (!candidates.length) return null;
  const { work, edition } = candidates.sort((a, b) => hash(`${dateKey}:${a.work.key}`) - hash(`${dateKey}:${b.work.key}`))[0];
  const isbn = (edition.isbn || []).map((value) => isbnParts(value)).find((parts) => parts.valid);
  return {
    id: `hot-${language}-${String(work.key).split('/').pop()}`,
    external: true,
    hotLanguage: language,
    title: String(edition.title || work.title).slice(0, 300),
    author: work.author_name.join(', ').slice(0, 300),
    publisher: edition.publisher?.[0] || '',
    language,
    publication_year: String(work.first_publish_year || ''),
    isbn: isbn?.isbn13 || isbn?.isbn10 || '',
    cover_url: `https://covers.openlibrary.org/b/id/${edition.cover_i || work.cover_i}-M.jpg`,
    description: '',
    is_read: false,
    status: 'owned',
  };
}
