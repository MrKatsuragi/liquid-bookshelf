import assert from 'node:assert/strict';
import test from 'node:test';
import { findGoogleBooksCover } from '../lib/book-search/google-cover.js';

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return payload; },
  };
}

test('Google cover fallback selects the requested ISBN edition and upgrades HTTP URLs', async () => {
  const calls = [];
  const cover = await findGoogleBooksCover({ isbn13: '9780306406157' }, {
    fetchImpl: async (url) => {
      calls.push(url);
      return response({ items: [{
        volumeInfo: {
          industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780306406157' }],
          imageLinks: { thumbnail: 'http://books.google.com/books/content?id=edition' },
        },
      }] });
    },
  });

  assert.equal(cover.url, 'https://books.google.com/books/content?id=edition');
  assert.equal(cover.source, 'google-books-cover');
  assert.equal(calls.length, 1);
  assert.match(calls[0], /isbn%3A9780306406157/);
});

test('ISBN fallback rejects a Google result for a different edition', async () => {
  const cover = await findGoogleBooksCover({ isbn13: '9780306406157' }, {
    fetchImpl: async () => response({ items: [{
      volumeInfo: {
        industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780000000002' }],
        imageLinks: { large: 'https://example.com/wrong-edition.jpg' },
      },
    }] }),
  });

  assert.equal(cover, null);
});

test('title and author fallback accepts a strong match without an ISBN', async () => {
  const cover = await findGoogleBooksCover({ title: 'Metro 2033', author: 'Dmitry Glukhovsky' }, {
    fetchImpl: async () => response({ items: [
      { volumeInfo: { title: 'Unrelated Metro Guide', authors: ['Someone Else'], imageLinks: { medium: 'https://example.com/no.jpg' } } },
      { volumeInfo: { title: 'Metro 2033', authors: ['Dmitry Glukhovsky'], imageLinks: { large: 'https://example.com/metro.jpg' } } },
    ] }),
  });

  assert.equal(cover.url, 'https://example.com/metro.jpg');
});

test('rate limits fail soft and do not produce a cover', async () => {
  const cover = await findGoogleBooksCover({ title: 'Watchmen', author: 'Alan Moore' }, {
    fetchImpl: async () => response({}, 429),
  });

  assert.equal(cover, null);
});
