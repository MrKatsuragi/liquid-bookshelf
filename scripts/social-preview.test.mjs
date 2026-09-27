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
  assert.equal(next.inbox.length, 3);
  assert.equal(next.suggested.length, 3);
  assert.equal(next.suggested[0].is_read, false);
  assert.equal(next.suggested[0].status, 'suggested');
  assert.equal(next.suggested[0].recommendation_source, 'friend');
  assert.equal(next.suggested[0].preview_suggested, true);
  assert.ok(next.suggested.every(book => book.is_read === false && book.status === 'suggested'));
  assert.deepEqual(reduce(next, { type: 'accept', id: 'share-0' }), next);
});
test('canonical duplicates including ISBN10/13 and repeated inbox editions never add copies', () => {
  const initial = createSocialDemo('alice');
  const existing = { ...demoBooks[1], id: 'real-id', isbn: '0140328726', status: 'owned' };
  const next = reduce(initial, { type: 'accept', id: 'share-1', books: [existing] });
  assert.equal(next.suggested.length, 0);
  assert.equal(next.notice, 'Already on your shelf.');
  const accepted = reduce(initial, { type: 'accept-books', id: 'share-0', bookIds: [demoBooks[0].id], books: [] });
  const duplicate = { ...accepted, inbox: [{ id: 'repeat', book: demoBooks[0], books: [demoBooks[0]] }] };
  assert.equal(reduce(duplicate, { type: 'accept', id: 'repeat' }).suggested.length, 1);
});
test('ignore, friend requests and demo sharing only change local social state', () => {
  let state = createSocialDemo('alice');
  state = reduce(state, { type: 'ignore', id: 'share-2' });
  assert.equal(state.inbox.length, 3);
  state = reduce(state, { type: 'accept-request', id: 'demo-pageturner' });
  assert.ok(state.friends.includes('demo-pageturner'));
  assert.equal(state.requests.length, 0);
  state = reduce(state, { type: 'request', id: 'demo-novelneighbor' });
  assert.deepEqual(state.sentRequests, ['demo-novelneighbor']);
  state = reduce(state, { type: 'cancel-request', id: 'demo-novelneighbor' });
  assert.deepEqual(state.sentRequests, []);
  state = reduce(state, { type: 'share', friendId: 'demo-bookworm', book: demoBooks[0], message: 'Thought you would like this.' });
  assert.match(state.notice, /Sent a book to Bookworm 📚/);
  assert.equal(state.sentShares.length, 1);
  assert.equal(state.sentShares[0].message, 'Thought you would like this.');
  assert.deepEqual(reduce(state, { type: 'share', friendId: 'not-a-friend', book: demoBooks[0] }), state);
});
test('account reset and stale account actions cannot expose a previous demo shelf', () => {
  const initial = createSocialDemo('alice');
  assert.equal(reduce(initial, { type: 'accept', id: 'share-0', ownerId: 'bob' }), initial);
  const next = reduce(reduce(initial, { type: 'accept', id: 'share-0' }), { type: 'reset', ownerId: 'bob' });
  assert.equal(next.ownerId, 'bob');
  assert.equal(next.suggested.length, 0);
  assert.equal(next.inbox.length, 4);
});
test('social modules contain no network or persistent storage operations', () => {
  for (const path of ['../lib/social/preview.js', '../components/preview-social.js']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\bfetch\s*\(|supabase\.|localStorage\.|indexedDB\.|navigator\.share/);
  }
});

test('flat discovery cards animate physical positions and remain reduced-motion safe', () => {
  const css = readFileSync(new URL('../app/social-preview.css', import.meta.url), 'utf8');
  const component = readFileSync(new URL('../components/library-highlights.js', import.meta.url), 'utf8');
  assert.match(css, /transform 650ms cubic-bezier\(\.22,\.75,\.25,1\)/);
  assert.match(css, /filter 650ms cubic-bezier\(\.22,\.75,\.25,1\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.discovery-card,\.discovery-cover\{transition-duration:40ms!important\}\.discovery-card\{filter:none!important\}\}/);
  assert.match(css, /discovery-card-previous\{transform:translateX\(-38\.5%\) scale\(\.95\);opacity:\.52;filter:blur\(2px\)/);
  assert.match(css, /discovery-card-next\{transform:translateX\(38\.5%\) scale\(\.95\);opacity:\.52;filter:blur\(2px\)/);
  assert.match(component, /event\.stopPropagation\(\)/);
  assert.match(component, /if \(moving/);
  assert.match(component, /Math\.abs\(dx\) < 52/);
  assert.match(component, /Math\.abs\(dx\) <= Math\.abs\(dy\) \* 1\.2/);
  assert.doesNotMatch(component, /open-book-spread/);
});
test('friend removal, privacy, local read state and Suggested to Owned are fully interactive', () => {
  let state = createSocialDemo('alice');
  assert.equal(state.friends.length, 4);
  state = reduce(state, { type: 'privacy', value: false }); assert.equal(state.libraryVisible, false);
  state = reduce(state, { type: 'confirm-remove', id: 'demo-bookworm' }); assert.equal(state.confirmRemove, 'demo-bookworm');
  state = reduce(state, { type: 'remove-friend', id: 'demo-bookworm' }); assert.equal(state.friends.includes('demo-bookworm'), false);
  state = reduce(createSocialDemo('alice'), { type: 'accept', id: 'share-0', books: [] });
  const id = state.suggested[0].id;
  state = reduce(state, { type: 'mark-read', id, value: true }); assert.equal(state.suggested[0].is_read, true);
  state = reduce(state, { type: 'mark-owned', id }); assert.equal(state.suggested[0].status, 'owned'); assert.equal(state.suggested[0].preview_suggested, false);
});

test('social panels preserve an internal navigation stack without changing routes', () => {
  let state = createSocialDemo('alice');
  state = reduce(state, { type: 'open', panel: { kind: 'friends' } });
  state = reduce(state, { type: 'open', panel: { kind: 'library', friendId: 'demo-shelfexplorer' } });
  assert.equal(state.panel.kind, 'library');
  assert.deepEqual(state.panelStack, [{ kind: 'friends' }]);
  state = reduce(state, { type: 'back' });
  assert.equal(state.panel.kind, 'friends');
  assert.deepEqual(state.panelStack, []);
  state = reduce(state, { type: 'back' });
  assert.equal(state.panel, null);
});
