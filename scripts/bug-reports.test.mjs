// Regressions for the bug reports of December 2026 (Control Room → Bug Box).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('app/app-consistency.css');
const app = read('components/bookshelf-app.js');

test('a See all page starts beside the sidebar, after the rule that sets inset', () => {
  assert.ok(css.indexOf(':root:has(.desk-sidebar) .full-page { left:var(--desk-side-w); }') > css.indexOf('position:fixed; inset:0; z-index:calc(var(--z-modal) - 1)'));
});

test('the phone profile header cancels the padding of its own panel', () => {
  assert.ok(css.includes('.modal-backdrop > .profile-modal > .modal-header.editor-header { top:calc(-1 * (var(--space-6) + env(safe-area-inset-top)));'));
});

test('empty Inbox actions stack on phones', () => {
  assert.ok(css.includes('.inbox-empty-actions { display:grid; grid-template-columns:minmax(0, 1fr);'));
});

test('starring a book redraws the profile page', () => {
  const toggle = app.slice(app.indexOf('async function toggleFavorite'), app.indexOf('const shelfCounts'));
  assert.ok(toggle.includes('dispatchEvent(new Event(FAVORITES_CHANGED_EVENT))'));
  assert.ok(read('components/reader-profile.js').includes('[FRIENDSHIP_CHANGED_EVENT, FAVORITES_CHANGED_EVENT]'));
  assert.ok(read('app/(shell)/u/[username]/page.js').includes('{(friend || self) && <ProfileRefreshWatcher />}'));
});

test('no Recently added row while the grid is already newest first', () => {
  assert.ok(app.includes("recentInGrid={sortBy === 'recent'}"));
  assert.ok(read('components/home-top.js').includes('{!recentInGrid && <Row id="recent"'));
});

test('starring a book writes onto the saved list, not the copy loaded at start', () => {
  const toggle = app.slice(app.indexOf('async function toggleFavorite'), app.indexOf('const shelfCounts'));
  assert.ok(toggle.indexOf("select('favorite_book_ids')") >= 0 && toggle.indexOf("select('favorite_book_ids')") < toggle.indexOf('.update('));
});

test('the Inbox does not say it is caught up while a friend request is waiting', () => {
  assert.ok(read('components/preview-social.js').includes('{!shownInbox.length && !shownRequests.length && !state.inboxLoading &&'));
});
