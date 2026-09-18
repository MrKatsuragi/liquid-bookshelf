import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSocialDemo, demoBooks, socialDemoAllowed, socialDemoReducer as reduce } from '../lib/social/preview.js';

test('social demo requires Preview/dev enablement and refuses production hosts', () => {
  for (const hostname of ['liquidbookshelf.com', 'www.liquidbookshelf.com', 'liquid-bookshelf.vercel.app']) assert.equal(socialDemoAllowed(true, hostname), false);
  assert.equal(socialDemoAllowed(false, 'example-preview.vercel.app'), false);
  assert.equal(socialDemoAllowed(true, ''), false);
  assert.equal(socialDemoAllowed(true, 'localhost'), true);
  assert.equal(socialDemoAllowed(true, 'liquid-bookshelf-example.vercel.app'), true);
});
test('accepted recommendations are unread, suggested and have no ownership', () => {
  const initial = createSocialDemo('alice');
  const next = reduce(initial, { type: 'accept', id: 'share-0', books: [], createdAt: '2026-09-18T12:00:00Z' });
  assert.equal(initial.suggested.length, 0);
  assert.equal(next.inbox.length, 2);
  assert.equal(next.suggested.length, 1);
  assert.equal(next.suggested[0].is_read, false);
  assert.equal(next.suggested[0].status, null);
  assert.equal(next.suggested[0].recommendation_source, 'friend');
  assert.equal(next.suggested[0].preview_suggested, true);
  assert.deepEqual(reduce(next, { type: 'accept', id: 'share-0' }), next);
});
test('canonical duplicates including ISBN10/13 and repeated inbox editions never add copies', () => {
  const initial = createSocialDemo('alice');
  const existing = { ...demoBooks[1], id: 'real-id', isbn: '0140328726', status: 'owned' };
  const next = reduce(initial, { type: 'accept', id: 'share-1', books: [existing] });
  assert.equal(next.suggested.length, 0);
  assert.equal(next.notice, 'Already on your shelf.');
  const accepted = reduce(initial, { type: 'accept', id: 'share-0', books: [] });
  const duplicate = { ...accepted, inbox: [{ id: 'repeat', book: demoBooks[0] }] };
  assert.equal(reduce(duplicate, { type: 'accept', id: 'repeat' }).suggested.length, 1);
});
test('ignore, friend requests and demo sharing only change local social state', () => {
  let state = createSocialDemo('alice');
  state = reduce(state, { type: 'ignore', id: 'share-2' });
  assert.equal(state.inbox.length, 2);
  state = reduce(state, { type: 'accept-request', id: 'demo-pageturner' });
  assert.ok(state.friends.includes('demo-pageturner'));
  assert.equal(state.requests.length, 0);
  state = reduce(state, { type: 'request', id: 'demo-shelfexplorer' });
  assert.deepEqual(state.sentRequests, ['demo-shelfexplorer']);
  state = reduce(state, { type: 'share', friendId: 'demo-bookworm' });
  assert.match(state.notice, /Sent to Bookworm 📚/);
  assert.deepEqual(reduce(state, { type: 'share', friendId: 'not-a-friend' }), state);
});
test('account reset and stale account actions cannot expose a previous demo shelf', () => {
  const initial = createSocialDemo('alice');
  assert.equal(reduce(initial, { type: 'accept', id: 'share-0', ownerId: 'bob' }), initial);
  const next = reduce(reduce(initial, { type: 'accept', id: 'share-0' }), { type: 'reset', ownerId: 'bob' });
  assert.equal(next.ownerId, 'bob');
  assert.equal(next.suggested.length, 0);
  assert.equal(next.inbox.length, 3);
});
test('social modules contain no network or persistent storage operations', () => {
  for (const path of ['../lib/social/preview.js', '../components/preview-social.js']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\bfetch\s*\(|supabase\.|localStorage\.|indexedDB\.|navigator\.share/);
  }
});
