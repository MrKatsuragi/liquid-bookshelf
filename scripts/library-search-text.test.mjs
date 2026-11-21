import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bookSearchText, bookTitleAuthorText } from '../lib/library-search-text.js';

const book = {
  title: 'Kürk Mantolu Madonna',
  author: 'Sabahattin Ali',
  publisher: 'YKY',
  publication_year: 1943,
  isbn: '9789753638029',
  is_read: true,
  tags: [{ name: 'meta:Classic' }],
  categories: [{ name: 'Novels' }],
};

test('library search text folds every searchable field once', () => {
  const text = bookSearchText(book);
  for (const part of ['kurk mantolu madonna', 'sabahattin ali', 'yky', '1943', '9789753638029', 'read', 'classic', 'novels']) {
    assert.ok(text.includes(part), part);
  }
  assert.equal(text.includes('meta:'), false);
  assert.equal(bookSearchText(book), text);
  assert.equal(bookTitleAuthorText(book), 'kurk mantolu madonna sabahattin ali');
});

test('an edited book (a new object) gets fresh search text', () => {
  const before = bookSearchText(book);
  const edited = { ...book, title: 'Içimizdeki Şeytan' };
  assert.notEqual(bookSearchText(edited), before);
  assert.ok(bookSearchText(edited).includes('icimizdeki seytan'));
  assert.ok(bookTitleAuthorText(edited).startsWith('icimizdeki seytan'));
});

test('books without tags or categories still search', () => {
  assert.ok(bookSearchText({ title: 'Dune', author: 'Frank Herbert', is_read: false }).includes('dune frank herbert'));
});

test('library cards skip redraws but always act on current state', async () => {
  const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.match(source, /const LibraryBookCard = memo\(function LibraryBookCard\(/);
  assert.match(source, /<LibraryBookCard[\s\S]{0,400}actions=\{cardActions\}/);
  // The actions ref is refreshed after every render (no dependency list), so skipped cards never hold old handlers.
  assert.match(source, /useLayoutEffect\(\(\) => \{\s+cardActions\.current = \{[\s\S]*?\r?\n {4}\};\r?\n {2}\}\);/);
  assert.match(source, /setOpenMenuId\(\(current\) => \(current === book\.id \? null : book\.id\)\)/);
  assert.match(source, /bookSearchText\(book\)\.includes\(needle\)/);
});

test('typing in the library search redraws only the search boxes, not the app', async () => {
  const app = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const search = await readFile(new URL('../components/library-search.js', import.meta.url), 'utf8');
  assert.equal(app.includes('searchDraft'), false, 'the app keeps no per-keystroke search state');
  assert.match(app, /books: displayBooks,\s+onEmpty: \(\) => setSearchText\(''\),/);
  assert.match(search, /useSyncExternalStore\(subscribeDraft, readDraft, readServerDraft\)/);
  assert.match(search, /bookTitleAuthorText\(book\)\.includes\(needle\)/);
  // The hidden box (other screen size) doesn't search; clearing empties the shared text too.
  assert.match(search, /const needle = shown \? normalizeSearchText\(value\) : '';/);
  assert.match(search, /setDraftText\(''\); onClear\(\);/);
});
