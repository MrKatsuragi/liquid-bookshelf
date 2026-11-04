import test from 'node:test';
import assert from 'node:assert/strict';
import { inferMediaType, volumeFromTitle } from '../lib/book-search/media-type.js';
import { normalizeCandidate } from '../lib/book-search/candidates.js';

test('manga, comics and graphic novels are recognised from subjects, publishers and titles', () => {
  assert.equal(inferMediaType({ title: 'Naruto 1. Cilt', publisher: 'Gerekli Şeyler' }), 'manga');
  assert.equal(inferMediaType({ title: 'Death Note - Ölüm Defteri 1', publisher: 'Akılçelen Kitaplar' }), 'manga');
  assert.equal(inferMediaType({ title: 'Berserk 1', publisher: 'Dark Horse Manga' }), 'manga');
  assert.equal(inferMediaType({ title: 'Tokyo Ghoul', categories: ['Comics & Graphic Novels / Manga / Horror'] }), 'manga');
  assert.equal(inferMediaType({ title: 'Tex Sayı 45', publisher: 'Oğlak Yayıncılık' }), 'comic');
  assert.equal(inferMediaType({ title: 'Batman Year One', publisher: 'DC Comics' }), 'graphic_novel');
  assert.equal(inferMediaType({ title: 'Maus', categories: ['Graphic novels'] }), 'graphic_novel');
  assert.equal(inferMediaType({ title: 'Kürk Mantolu Madonna', publisher: 'Yapı Kredi Yayınları', categories: ['Turkish fiction'] }), 'book');
  assert.equal(inferMediaType({ title: 'Metro 2033', publisher: 'Marvelous Books' }), 'book');
});

test('series and volume come from explicit volume words, never a bare trailing number', () => {
  assert.deepEqual(volumeFromTitle('Naruto 1. Cilt'), { series: 'Naruto', volume: '1' });
  assert.deepEqual(volumeFromTitle('One Piece, Vol. 3'), { series: 'One Piece', volume: '3' });
  assert.deepEqual(volumeFromTitle('Berserk Volume 12'), { series: 'Berserk', volume: '12' });
  assert.deepEqual(volumeFromTitle('Tex Sayı 045'), { series: 'Tex', volume: '45' });
  assert.deepEqual(volumeFromTitle('Saga #7'), { series: 'Saga', volume: '7' });
  assert.deepEqual(volumeFromTitle('Metro 2033'), { series: '', volume: '' });
  assert.deepEqual(volumeFromTitle('1984'), { series: '', volume: '' });
});

test('search candidates carry the inferred type, series and volume; plain books get none', () => {
  const manga = normalizeCandidate({ title: 'Naruto 1. Cilt', authors: ['Masashi Kishimoto'], publisher: 'Gerekli Şeyler', source: 'Open Library Edition' });
  assert.equal(manga.mediaType, 'manga');
  assert.equal(manga.series, 'Naruto');
  assert.equal(manga.issueNumber, '1');
  const book = normalizeCandidate({ title: 'Harry Potter Vol. 2', authors: ['J. K. Rowling'], publisher: 'YKY', source: 'Open Library Edition' });
  assert.equal(book.mediaType, 'book');
  assert.equal(book.issueNumber, '');
});

test('work-wide subjects (every edition and adaptation) do not decide one edition', () => {
  const novel = normalizeCandidate({ title: 'Simyacı', authors: ['Paulo Coelho'], publisher: 'Can Yayınları', categories: ['Fiction', 'Graphic novels', 'Comic books, strips'], categoriesFromWork: true, source: 'Open Library Edition' });
  assert.equal(novel.mediaType, 'book');
  const edition = normalizeCandidate({ title: 'Simyacı', authors: ['Paulo Coelho'], publisher: 'Can Yayınları', categories: ['Comics & Graphic Novels / Literary'], source: 'Google Books' });
  assert.equal(edition.mediaType, 'graphic_novel');
});
