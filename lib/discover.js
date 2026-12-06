// Discover page: the Open Library queries behind each shelf row, the request parameters the
// /api/discover route accepts, and the picks made from the reader's own library (which author,
// which series). Pure functions, shared by the route, the page and scripts/discover.test.mjs.
import { foldSearchText } from './search-fold.js';

// The language chips: For you (all), Turkish, German, English, Comics.
export const discoverFilters = ['all', 'tur', 'ger', 'eng', 'comics'];
export const discoverSectionIds = ['popular', 'because', 'authors', 'new', 'series', 'short', 'classics', 'awards', 'comics'];
// Books per Discover row (computers show several screens of it with the ‹ › buttons).
export const discoverItemLimit = 24;
const maxNameLength = 100;

// A name from the reader's library, made safe to pass on: control characters and Lucene
// syntax go, whitespace collapses, and it has to contain a letter.
export function cleanDiscoverName(value) {
  const name = String(value ?? '')
    .replace(/[\p{Cc}"\\:()[\]{}^~*?!|&+]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxNameLength)
    .trim();
  return /\p{L}/u.test(name) ? name : '';
}

export function parseDiscoverParams(searchParams) {
  const filter = searchParams.get('filter');
  return {
    filter: discoverFilters.includes(filter) ? filter : 'all',
    author: cleanDiscoverName(searchParams.get('author')),
    owned: cleanDiscoverName(searchParams.get('owned')),
    series: cleanDiscoverName(searchParams.get('series')),
  };
}

const comicsTerm = '(subject_key:manga OR subject_key:comic_books_strips_etc)';
const fields = 'key,title,author_name,first_publish_year,cover_i';
// With a language chip on, Open Library also returns the matching edition of each work (its
// title and cover in that language), so "Because you read" in Turkish shows Turkish books.
const editionFields = ',editions,editions.title,editions.cover_i,editions.language';
const languageCodes = { tur: 'tr', ger: 'de', eng: 'en' };

// Turkish and German leave out works that also have an English edition when the row is about
// what is new or popular, so the row shows books from that language, not translated bestsellers.
function filterTerm(filter, { strict = false } = {}) {
  if (filter === 'comics') return comicsTerm;
  if (filter === 'all') return '';
  return strict && filter !== 'eng' ? `language:${filter} -language:eng` : `language:${filter}`;
}

function search(id, q, extra = {}, filter = 'all') {
  const lang = languageCodes[filter];
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...extra, ...(lang ? { lang } : {}), sort: 'readinglog', limit: String(discoverItemLimit + 6), fields: lang ? fields + editionFields : fields });
  return { id, url: `https://openlibrary.org/search.json?${params}` };
}

const join = (...terms) => terms.filter(Boolean).join(' ');

// One Open Library request per row. Rows the reader has no data for (author, series) are left out.
export function buildDiscoverQueries({ filter = 'all', author = '', owned = '', series = '', year = new Date().getUTCFullYear() } = {}) {
  const language = filterTerm(filter);
  const strictLanguage = filterTerm(filter, { strict: true });
  const queries = [
    filter === 'all'
      ? { id: 'popular', url: `https://openlibrary.org/trending/weekly.json?limit=${discoverItemLimit + 6}` }
      : search('popular', join(strictLanguage, `first_publish_year:[${year - 10} TO ${year}]`), {}, filter),
    author && search('because', language, { author }, filter),
    owned && search('authors', language, { author: owned }, filter),
    search('new', join(strictLanguage, `first_publish_year:[${year - 1} TO ${year}]`), {}, filter),
    series && search('series', language, { title: series }, filter),
    filter !== 'comics' && search('short', join(language, 'number_of_pages_median:[40 TO 180]'), {}, filter),
    filter !== 'comics' && search('classics', join(language, 'subject_key:classic_literature'), {}, filter),
    filter !== 'comics' && search('awards', join(language, 'subject:"award winners"'), {}, filter),
    filter === 'all' || filter === 'comics'
      ? search('comics', comicsTerm)
      : search('comics', join(comicsTerm, language), {}, filter),
  ];
  return queries.filter(Boolean);
}

// Open Library docs (search) or works (trending) → the items a row shows. Spam listings stuff
// titles with "|" and run long; books without a cover or author don't make a good shelf.
export function shapeDiscoverItems(docs = [], limit = discoverItemLimit) {
  const seen = new Set();
  const items = [];
  for (const doc of Array.isArray(docs) ? docs : []) {
    // The edition in the chosen language, when Open Library sent one: its title and cover win.
    const edition = Array.isArray(doc?.editions?.docs) ? doc.editions.docs[0] : null;
    const title = String(edition?.title || doc?.title || '').trim();
    const coverId = Number.isInteger(edition?.cover_i) && edition.cover_i > 0 ? edition.cover_i : doc?.cover_i;
    const author = Array.isArray(doc?.author_name) ? doc.author_name.slice(0, 2).join(', ') : '';
    const key = String(doc?.key || '');
    if (!title || title.length > 120 || title.includes('|') || !author || !Number.isInteger(coverId) || coverId <= 0 || !/^\/works\/OL\d+W$/.test(key) || seen.has(key)) continue;
    seen.add(key);
    items.push({
      key,
      title: title.slice(0, 300),
      author: author.slice(0, 300),
      cover: `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`,
      year: Number.isInteger(doc.first_publish_year) ? doc.first_publish_year : null,
    });
    if (items.length >= limit) break;
  }
  return items;
}

// Settled Open Library responses (in query order) → the route's sections; empty and failed rows go.
export function shapeDiscoverSections(results = []) {
  return results
    .map(({ id, data }) => ({ id, items: shapeDiscoverItems(data?.docs || data?.works) }))
    .filter((section) => discoverSectionIds.includes(section.id) && section.items.length);
}

// --- Picks from the reader's own library (client side) ---

const firstAuthor = (value) => String(value || '').split(/\s*(?:;|&|\/|,\s*(?=\p{Lu}\p{Ll}+\s+\p{Lu}))\s*/u)[0].trim();

function mostCommon(values) {
  const counts = new Map();
  for (const value of values) {
    const name = cleanDiscoverName(value);
    if (!name) continue;
    const fold = foldSearchText(name);
    const entry = counts.get(fold) || { name, count: 0 };
    entry.count += 1;
    counts.set(fold, entry);
  }
  let best = null;
  for (const entry of counts.values()) if (!best || entry.count > best.count) best = entry;
  return best?.name || '';
}

// "Because you read X": the author the reader has finished most books by.
// "More from authors you own": the author they own most books by, other than that one.
// "Continue a series": the series they own the most books of, not all of them read.
export function pickDiscoverSeeds(books = []) {
  const list = Array.isArray(books) ? books : [];
  const author = mostCommon(list.filter((book) => book?.is_read).map((book) => firstAuthor(book.author)));
  const authorFold = foldSearchText(author);
  const owned = mostCommon(list.filter((book) => book?.status !== 'suggested').map((book) => firstAuthor(book?.author)).filter((name) => foldSearchText(name) !== authorFold));
  const unreadSeries = new Set(list.filter((book) => book?.series && !book.is_read).map((book) => foldSearchText(book.series)));
  const series = mostCommon(list.map((book) => book?.series).filter((name) => name && unreadSeries.has(foldSearchText(name))));
  return { author, owned, series };
}

export function discoverQueryString({ filter = 'all', author = '', owned = '', series = '' } = {}) {
  const params = new URLSearchParams({ filter: discoverFilters.includes(filter) ? filter : 'all' });
  for (const [name, value] of Object.entries({ author, owned, series })) {
    const clean = cleanDiscoverName(value);
    if (clean) params.set(name, clean);
  }
  return params.toString();
}

// Today's pick leads a line of picks from your own shelf (swipe on phones, ‹ › on computers):
// unread books next ("Up next"), then read ones ("Read again"). The order turns once a day.
const PICK_LINE_SIZE = 8;
export function pickLine(books, dailyBook, day = new Date().toDateString()) {
  const rest = books.filter((book) => book?.id && book.title && book.id !== dailyBook?.id);
  let seed = 0;
  for (const char of day) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const turn = (list) => (list.length ? [...list.slice(seed % list.length), ...list.slice(0, seed % list.length)] : list);
  const unread = turn(rest.filter((book) => !book.is_read)).map((book) => ({ book, label: 'discoverUpNext' }));
  const read = turn(rest.filter((book) => book.is_read)).map((book) => ({ book, label: 'discoverReadAgain' }));
  return [...(dailyBook ? [{ book: dailyBook, label: 'todaysPick' }] : []), ...unread, ...read].slice(0, PICK_LINE_SIZE);
}
