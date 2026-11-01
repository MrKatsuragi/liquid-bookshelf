import test from 'node:test';
import assert from 'node:assert/strict';
import { preserveAcceptedCovers } from '../lib/social/durable-covers.js';

const recipient = '11111111-1111-4111-8111-111111111111';
const sender = '22222222-2222-4222-8222-222222222222';
const bookA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const bookB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

function fakeAdmin(descriptors, { failRpc = false } = {}) {
  const calls = [];
  return {
    calls,
    rpc: async (name, args) => {
      calls.push([name, args]);
      if (failRpc) return { data: null, error: { code: '42501' } };
      return { data: descriptors[args.target_id] ?? null, error: null };
    },
    storage: { from: (bucket) => ({ download: async (path) => {
      calls.push(['download', bucket, path]);
      return { data: new Blob([png], { type: 'image/png' }), error: null };
    } }) },
  };
}

function fakeClient() {
  const writes = { uploads: [], updates: [], removed: [] };
  return {
    writes,
    storage: { from: (bucket) => ({
      upload: async (path, body, options) => { writes.uploads.push({ bucket, path, type: options.contentType }); return { error: null }; },
      remove: async (paths) => { writes.removed.push(...paths); return { error: null }; },
    }) },
    from: (table) => ({ update: (fields) => {
      const filters = {};
      const chain = {
        eq: (column, value) => { filters[column] = value; return chain; },
        select: () => chain,
        single: async () => { writes.updates.push({ table, fields, filters }); return { data: { id: filters.id, cover_path: fields.cover_path || null, cover_url: fields.cover_url || null }, error: null }; },
      };
      return chain;
    } }),
  };
}

const optimizeCover = async (image) => ({ ...image, contentType: 'image/webp', extension: 'webp' });

test('private sender cover is copied into the recipient folder and attached to their own book', async () => {
  const admin = fakeAdmin({ [bookA]: { ownerId: sender, bucket: 'book-covers', path: `${sender}/books/x/cover.png`, revision: 'r1' } });
  const client = fakeClient();
  const preserved = await preserveAcceptedCovers({ client, admin, userId: recipient, books: [{ id: bookA, user_id: recipient }], optimizeCover, externalCover: async () => { throw new Error('unused'); } });
  assert.equal(client.writes.uploads.length, 1);
  assert.ok(client.writes.uploads[0].path.startsWith(`${recipient}/books/${bookA}/cover-`));
  assert.equal(client.writes.uploads[0].type, 'image/webp');
  assert.deepEqual(client.writes.updates[0].filters, { id: bookA, user_id: recipient });
  assert.equal(preserved.get(bookA).cover_path, client.writes.uploads[0].path);
  assert.deepEqual(admin.calls[0], ['social_asset', { reader_id: recipient, kind: 'accepted', target_id: bookA, book_id: null, item_position: null }]);
});

test('external cover is backed up and its provider URL kept; provider outage still keeps the URL', async () => {
  const url = 'https://covers.openlibrary.org/b/id/1-L.jpg';
  const admin = fakeAdmin({ [bookA]: { ownerId: sender, bucket: 'book-covers', path: null, externalUrl: url, revision: 'r2' }, [bookB]: { ownerId: sender, bucket: 'book-covers', path: null, externalUrl: url, revision: 'r3' } });
  const client = fakeClient();
  let fetches = 0;
  const externalCover = async () => { fetches += 1; if (fetches === 2) throw new Error('provider down'); return { body: png, contentType: 'image/png', extension: 'png', sourceUrl: url }; };
  const preserved = await preserveAcceptedCovers({ client, admin, userId: recipient, books: [{ id: bookA, user_id: recipient }, { id: bookB, user_id: recipient }], optimizeCover, externalCover });
  assert.equal(preserved.size, 2);
  const withPath = [...preserved.values()].filter((cover) => cover.cover_path);
  const urlOnly = [...preserved.values()].filter((cover) => !cover.cover_path);
  assert.equal(withPath.length, 1);
  assert.equal(withPath[0].cover_url, url);
  assert.equal(urlOnly.length, 1);
  assert.equal(urlOnly[0].cover_url, url);
});

test('books that already have covers, belong to someone else, or are unauthorized are left alone', async () => {
  const client = fakeClient();
  const admin = fakeAdmin({}, { failRpc: true });
  const preserved = await preserveAcceptedCovers({ client, admin, userId: recipient, books: [
    { id: bookA, user_id: recipient, cover_url: 'https://books.google.com/x' },
    { id: bookB, user_id: sender },
    { id: '33333333-3333-4333-8333-333333333333', user_id: recipient },
  ], optimizeCover, externalCover: async () => ({}) });
  assert.equal(preserved.size, 0);
  assert.equal(client.writes.uploads.length + client.writes.updates.length, 0);
  assert.equal(admin.calls.length, 1);
});

test('a descriptor pointing outside the sender folder is rejected', async () => {
  const admin = fakeAdmin({ [bookA]: { ownerId: sender, bucket: 'book-covers', path: `${recipient}/books/other/cover.png`, revision: 'r4' } });
  const client = fakeClient();
  const preserved = await preserveAcceptedCovers({ client, admin, userId: recipient, books: [{ id: bookA, user_id: recipient }], optimizeCover, externalCover: async () => ({}) });
  assert.equal(preserved.size, 0);
  assert.equal(admin.calls.filter((call) => call[0] === 'download').length, 0);
});
