import { normalizeSearchText } from './text.js';
export function fieldSearchUnavailable(discovery) {
  return !discovery.candidates?.length && Boolean(discovery.groups?.length)
    && discovery.groups.every(group => Boolean(group.error));
}
function relevance(value, query) {
  const text = normalizeSearchText(value);
  if (!text || !query) return 0;
  if (text === query) return 5;
  if (text.startsWith(query)) return 4;
  if (text.includes(query)) return 3;
  if (query.split(' ').every(token => text.includes(token))) return 2;
  if (!query.includes(' ') && query.length >= 4 && text.split(' ').some(word => oneEditApart(word, query))) return 1;
  return 0;
}
function oneEditApart(left, right) {
  if (Math.abs(left.length - right.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (left.length >= right.length) i++;
    if (right.length >= left.length) j++;
  }
  return edits + (i < left.length || j < right.length ? 1 : 0) <= 1;
}
// Within a match bucket keep the ranker's order (it already weighs popularity, language
// and edition quality), then show each distinct work once before its other editions.
export function titleSuggestions(results, query) {
  const normalized = normalizeSearchText(query);
  let ranked = results.map((book, index) => ({ book, index, score: relevance(book.displayTitle || book.title, normalized) }))
    .filter(row => row.score).sort((a, b) => b.score - a.score || a.index - b.index).map(row => row.book);
  // Nothing matched as typed: accept typos and a title typed together with its author.
  if (!ranked.length) ranked = results.filter(book => looseTitleMatch(book, normalized));
  return distinctWorksFirst(ranked);
}
// Every typed word appears in the title or author (allowing small typos), and at least
// one of them in the title.
// Volume words ("Naruto 1. Cilt", "Vol. 3") are optional: catalogues often leave them out.
const volumeWords = new Set(['cilt', 'vol', 'volume', 'sayi', 'no', 'kitap', 'band', 'bd', 'tome']);
export function looseTitleMatch(book, normalizedQuery) {
  const typed = normalizedQuery.split(' ').filter(Boolean);
  const tokens = typed.filter(token => !volumeWords.has(token)).length ? typed.filter(token => !volumeWords.has(token)) : typed;
  const titleWords = normalizeSearchText(book.displayTitle || book.title).split(' ').filter(Boolean);
  const authorWords = normalizeSearchText(selectedBookAuthor(book)).split(' ').filter(Boolean);
  if (!tokens.length || !titleWords.length) return false;
  const matches = (token, words) => words.some(word => word === token
    || (token.length >= 3 && word.startsWith(token))
    || (token.length >= 4 && editDistanceWithin(word, token, token.length >= 8 ? 2 : 1)));
  return tokens.some(token => matches(token, titleWords)) && tokens.every(token => matches(token, titleWords) || matches(token, authorWords));
}
// Damerau-Levenshtein (adjacent swaps count once), stopping early past `limit`.
function editDistanceWithin(left, right, limit) {
  if (Math.abs(left.length - right.length) > limit) return false;
  let previous = null, row = Array.from({ length: right.length + 1 }, (_, j) => j);
  for (let i = 1; i <= left.length; i++) {
    const next = [i];
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + cost);
      if (previous && i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) next[j] = Math.min(next[j], previous[j - 2] + 1);
    }
    if (Math.min(...next) > limit) return false;
    previous = row; row = next;
  }
  return row[right.length] <= limit;
}
function workKey(book) {
  return normalizeSearchText(book.displayTitle || book.title || '') + '|' + normalizeSearchText(selectedBookAuthor(book)).split(' ')[0];
}
function distinctWorksFirst(books) {
  const seen = new Set(), first = [], rest = [];
  for (const book of books) {
    const key = workKey(book);
    (seen.has(key) ? rest : first).push(book);
    seen.add(key);
  }
  return [...first, ...rest];
}
export function authorSuggestions(results, query) {
  const normalized = normalizeSearchText(query);
  return results.map(book => {
    const authors = book.authors?.length ? book.authors : [selectedBookAuthor(book)];
    const matches = authors.map(author => ({ name: normalizeSearchText(author), score: relevance(author, normalized) }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return { book, ...matches[0] };
  }).filter(row => row.score).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)
    || normalizeSearchText(a.book.displayTitle || a.book.title).localeCompare(normalizeSearchText(b.book.displayTitle || b.book.title)))
    .map(row => row.book);
}
function selectionQuality(book) {
  return [selectedBookAuthor(book), book.publisher, book.isbn, book.coverUrl || book.cover_url, book.language].filter(Boolean).length;
}
export function selectedBookAuthor(book) {
  return [book.editionAuthor, book.editionIdentity?.editionAuthor, book.displayAuthor, book.author, book.authors?.filter(Boolean).join(', ')]
    .find(value => typeof value === 'string' && value.trim())?.trim() || '';
}
export function selectedBookMetadata(book) {
  return {
    title: book.editionTitle || book.displayTitle || book.title || '',
    author: selectedBookAuthor(book),
    language: book.editionLanguage || book.displayLanguage || book.language || '',
    publisher: book.editionPublisher || book.displayPublisher || book.publisher || '',
    publication_year: book.editionYear || book.year || book.publication_year || '',
    isbn: book.editionISBN || book.isbn || '',
    cover_url: book.editionCover || book.displayCover || book.cover_url || book.coverUrl || '',
    series: book.editionSeries || book.series || '',
    issue_number: book.editionIssueNumber || book.issue_number || book.issueNumber || '',
    metadataTags: book.metadataTags || [],
    media_type: book.editionMediaType || book.media_type || book.mediaType || 'book',
    barcode: book.editionBarcode || book.barcode || '',
    sourceIds: book.sourceIds || {},
  };
}
