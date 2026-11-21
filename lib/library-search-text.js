import { normalizeSearchText } from './book-search/text.js';

// The library search compares the typed text with each book's folded text (case, accents and
// Turkish letters ignored). Folding thousands of books again on every keystroke made typing lag,
// so each book's text is folded once and remembered until that book object changes (an edit
// replaces the object, so the cache can never show old text).
const fullText = new WeakMap();
const titleAuthorText = new WeakMap();

// Everything the library filter searches: title, author, language, publisher, year, ISBN,
// read state, tags and categories.
export function bookSearchText(book) {
  let text = fullText.get(book);
  if (text === undefined) {
    text = normalizeSearchText([
      book.title,
      book.author,
      book.language,
      book.publisher,
      book.publication_year,
      book.isbn,
      book.is_read ? 'read' : 'unread',
      ...(book.tags || []).map((tag) => tag.name.replace(/^meta:/i, '')),
      ...(book.categories || []).map((category) => category.name),
    ].join(' '));
    fullText.set(book, text);
  }
  return text;
}

// Title and author only, for the suggestions shown under the search box while typing.
export function bookTitleAuthorText(book) {
  let text = titleAuthorText.get(book);
  if (text === undefined) {
    text = normalizeSearchText(`${book.title || ''} ${book.author || ''}`);
    titleAuthorText.set(book, text);
  }
  return text;
}
