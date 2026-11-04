import test from 'node:test';
import assert from 'node:assert/strict';
import { titleSuggestions, authorSuggestions, selectedBookAuthor, selectedBookMetadata, fieldSearchUnavailable } from '../lib/book-search/field-adapters.js';

test('field search distinguishes all-provider failure from genuine empty or partial results', () => {
  assert.ok(fieldSearchUnavailable({ candidates: [], groups: [{ error: 'http 429' }, { error: 'timeout' }] }));
  assert.equal(fieldSearchUnavailable({ candidates: [], groups: [{ error: '' }, { error: 'http 429' }] }), false);
  assert.equal(fieldSearchUnavailable({ candidates: [{ title: 'Crime' }], groups: [{ error: 'partial failure' }] }), false);
});

test('title intent orders exact, prefix, contained, normalized token and fuzzy book matches', () => {
  const rows = ['Crimes', 'About crime', 'Crime and Punishment', 'Crime', 'Other title'].map(title => ({ title, author: 'Reader' }));
  assert.deepEqual(titleSuggestions(rows, 'crime').map(book => book.title), ['Crime', 'Crimes', 'Crime and Punishment', 'About crime']);
  assert.equal(titleSuggestions([{ title: 'Suç ve Ceza' }], 'suc')[0].title, 'Suç ve Ceza');
  assert.equal(titleSuggestions([{ title: 'Crime' }], 'crimr').length, 1);
  assert.equal(titleSuggestions([{ title: 'Other', author: 'Crime Author' }], 'crime').length, 0);
});
test('author intent returns complete editions grouped by author relevance then normalized title A–Z', () => {
  const rows = [
    { title: 'Notes from Underground', author: 'Fyodor Dostoyevsky', isbn: 'a' },
    { title: 'A memoir', author: 'Anna Dostoyevskaya' },
    { title: 'Demons', author: 'Fyodor Dostoyevsky', publisher: 'Example' },
    { title: 'Crime and Punishment', authors: ['Fyodor Dostoyevsky'], author: '' },
    { title: 'Dostoyevsky biography', author: 'Unrelated Writer' },
  ];
  const matched = authorSuggestions(rows, 'dosto');
  assert.deepEqual(matched.map(book => book.title), ['A memoir', 'Crime and Punishment', 'Demons', 'Notes from Underground']);
  assert.strictEqual(matched[2], rows[2]);
  assert.equal(authorSuggestions(rows, 'Fyodor Dostoyevsky')[0].title, 'Crime and Punishment');
});
test('author autofill accepts edition identity, display identity and arrays, skipping blank strings', () => {
  assert.equal(selectedBookAuthor({ editionAuthor: 'Fyodor', author: '' }), 'Fyodor');
  assert.equal(selectedBookAuthor({ displayAuthor: ' ', author: '', authors: ['Ada', 'Alex'] }), 'Ada, Alex');
  assert.equal(selectedBookAuthor({ displayAuthor: 'Reader', author: 'Fallback' }), 'Reader');
});
test('the shared selection transformation autofills all edition metadata from either field', () => {
  const book = { editionTitle: 'Crime', editionAuthor: 'Fyodor', editionPublisher: 'Publisher', editionISBN: '9780140328721', editionLanguage: 'tr', editionYear: '2020', displayCover: '/cover.jpg', editionSeries: 'Classics', editionIssueNumber: '2', metadataTags: ['classic'] };
  assert.deepEqual(selectedBookMetadata(book), { title: 'Crime', author: 'Fyodor', publisher: 'Publisher', isbn: '9780140328721', language: 'tr', publication_year: '2020', cover_url: '/cover.jpg', series: 'Classics', issue_number: '2', metadataTags: ['classic'], media_type: 'book', barcode: '', sourceIds: {} });
});
test('with no direct match, titles accept small typos and a trailing author name', () => {
  const rows = [{ title: 'Kürk Mantolu Madonna', author: 'Sabahattin Ali' }, { title: 'Az', author: 'Hakan Günday' }, { title: 'Tutunamayanlar', author: 'Oğuz Atay' }, { title: 'Başka Bir Kitap', author: 'Hakan Günday' }];
  assert.deepEqual(titleSuggestions(rows, 'kurk mantlu madona').map(book => book.title), ['Kürk Mantolu Madonna']);
  assert.deepEqual(titleSuggestions(rows, 'Az Hakan Günday').map(book => book.title), ['Az']);
  assert.deepEqual(titleSuggestions(rows, 'tutunamayanalr').map(book => book.title), ['Tutunamayanlar']);
  assert.deepEqual(titleSuggestions(rows, 'Hakan Günday').map(book => book.title), []);
  assert.deepEqual(titleSuggestions(rows, 'kitap yok'), []);
});
test('volume words are optional when nothing matched as typed', () => {
  const rows = [{ title: 'Naruto 1', author: 'Masashi Kishimoto' }, { title: 'Naruto 12', author: 'Masashi Kishimoto' }];
  assert.deepEqual(titleSuggestions(rows, 'Naruto 1. Cilt').map(book => book.title), ['Naruto 1']);
});
