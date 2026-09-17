import { normalizeSearchText } from './text.js';
export function titleSuggestions(results, query) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  return tokens.length ? results.filter(book => tokens.every(token => normalizeSearchText(book.displayTitle || book.title).includes(token))) : [];
}
export function authorSuggestions(results, query) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  const names = new Map();
  for (const book of results) for (const author of (book.authors?.length ? book.authors : String(book.displayAuthor || book.author || '').split(/;\s*/))) {
    const normalized = normalizeSearchText(author);
    if (tokens.length && tokens.every(token => normalized.includes(token)) && !names.has(normalized)) names.set(normalized, author);
  }
  return [...names.values()].slice(0, 12);
}
