import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCoverStoragePath,
  fetchTrustedCover,
  isPrivateIpAddress,
  normalizeTrustedCoverUrl,
} from '../lib/server/cover-import.js';

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

function response(body, { status = 200, contentType = 'image/jpeg', location = '', contentLength } = {}) {
  const headers = new Headers({ 'content-type': contentType });
  if (location) headers.set('location', location);
  if (contentLength !== undefined) headers.set('content-length', String(contentLength));
  return new Response(body, { status, headers });
}

test('trusted Open Library and Google cover URLs normalize to HTTPS', () => {
  assert.equal(normalizeTrustedCoverUrl('http://covers.openlibrary.org/b/id/123-L.jpg').protocol, 'https:');
  assert.equal(normalizeTrustedCoverUrl('https://books.google.com/books/content?id=abc').hostname, 'books.google.com');
});

test('untrusted cover hosts are rejected', () => {
  assert.throws(
    () => normalizeTrustedCoverUrl('https://example.com/cover.jpg'),
    /not allowed/,
  );
});

test('redirects to private or untrusted destinations are rejected', async () => {
  await assert.rejects(
    fetchTrustedCover('https://covers.openlibrary.org/b/id/123-L.jpg', {
      fetchImpl: async () => response('', { status: 302, location: 'http://127.0.0.1/admin' }),
      lookupImpl: publicLookup,
    }),
    /not allowed/,
  );
  assert.equal(isPrivateIpAddress('127.0.0.1'), true);
  assert.equal(isPrivateIpAddress('10.0.0.2'), true);
  assert.equal(isPrivateIpAddress('93.184.216.34'), false);
});

test('HTML responses are rejected even when HTTP succeeds', async () => {
  await assert.rejects(
    fetchTrustedCover('https://books.google.com/books/content?id=abc', {
      fetchImpl: async () => response('<html>error</html>', { contentType: 'text/html' }),
      lookupImpl: publicLookup,
    }),
    /supported image/,
  );
});

test('oversized cover responses are rejected before upload', async () => {
  await assert.rejects(
    fetchTrustedCover('https://covers.openlibrary.org/b/id/123-L.jpg', {
      fetchImpl: async () => response('', { contentLength: 5 * 1024 * 1024 + 1 }),
      lookupImpl: publicLookup,
    }),
    /too large/,
  );
});

test('supported image bytes and content type are returned for Storage upload', async () => {
  const result = await fetchTrustedCover('https://covers.openlibrary.org/b/id/123-L.jpg', {
    fetchImpl: async () => response(Buffer.from('jpeg-bytes'), { contentType: 'image/jpeg' }),
    lookupImpl: publicLookup,
  });
  assert.equal(result.contentType, 'image/jpeg');
  assert.equal(result.extension, 'jpg');
  assert.equal(Buffer.from(result.body).toString(), 'jpeg-bytes');
});

test('same book and source produce an idempotent Storage path', () => {
  const first = buildCoverStoragePath({ userId: 'user-a', bookId: '11111111-1111-4111-8111-111111111111', sourceUrl: 'https://books.google.com/books/content?id=abc', extension: 'jpg' });
  const second = buildCoverStoragePath({ userId: 'user-a', bookId: '11111111-1111-4111-8111-111111111111', sourceUrl: 'https://books.google.com/books/content?id=abc', extension: 'jpg' });
  assert.equal(first, second);
  assert.match(first, /^user-a\/books\/11111111-1111-4111-8111-111111111111\/cover-[a-f0-9]{20}\.jpg$/);
});
