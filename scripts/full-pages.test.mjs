import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('app/app-consistency.css');
const rule = (selector) => css.slice(css.indexOf(`\n${selector} {`) + 1).split('\n')[0];

test('every See all opens the same full page', () => {
  assert.ok(read('components/reader-profile.js').includes('<FullPage title={title} count={books.length}'), 'favourites');
  assert.ok(read('components/discover-page.js').includes('<FullPage title={title} count={items.length}'), 'Discover rows');
  assert.ok(read('components/preview-social.js').includes("<FullPage title={t('socialLentBorrowed')}"), 'lent and borrowed');
  assert.ok(!read('components/discover-page.js').includes('expanded'), 'Discover rows no longer grow in place');
});

test('a full page takes the status-bar room once, in its bar', () => {
  // The old favourites page had it twice (page padding and bar padding): the gap at the top.
  assert.ok(rule('.full-page').includes('padding:0 0 calc(24px + env(safe-area-inset-bottom))'));
  assert.ok(!rule('.full-page').includes('safe-area-inset-top'));
  assert.ok(rule('.full-page-bar').includes('padding:calc(8px + env(safe-area-inset-top)) 16px 8px'));
  assert.ok(rule('.full-page-grid').includes('repeat(auto-fill, minmax(104px, 1fr))'), 'columns follow the width');
  assert.ok(css.includes('.social-panel:not(.is-friends), .full-page, .notes-page) .mobile-tabbar { display:none; }'));
  // Under the book window (a book opened from the page shows on top), over the Friends panel.
  assert.ok(rule('.full-page').includes('z-index:calc(var(--z-modal) - 1)') && rule('.full-page.is-over-panel').includes('z-index:1610'));
});

test('Discover: the top bar searches for books to add, and owned books carry a tick', () => {
  const app = read('components/bookshelf-app.js');
  assert.ok(app.includes('{discoverOpen ? <DiscoverSearch t={t} onSearch={searchToAdd} /> : <LibrarySearch'));
  const search = app.slice(app.indexOf('function searchToAdd('), app.indexOf('function searchToAdd(') + 200);
  assert.ok(search.includes('openAddBook();') && search.includes('setBookLookup(query);') && search.includes('setSuggestionsOpen(true);'));
  assert.ok(read('components/discover-page.js').includes('{owned && <span className="discover-owned-mark" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>}'));
  // A grey round tick at the Read tick's corner (user choice 2026-12-05), never the green one.
  assert.ok(rule('.discover-owned-mark').includes('right:5px; bottom:5px;') && !rule('.discover-owned-mark').includes('#1c9a52'));
  assert.ok(!read('components/account-menu.js').includes("<span><UserRound size={16} /> {t('viewProfile')}</span>"), 'Settings page has no View profile row');
  assert.ok(read('components/feedback-menu.js').includes('<span className="menu-section-label">'), 'Feedback heading like every other section');
});

test('phones: the status bar sits on the page colour on Home too, not on the grey search bar', () => {
  // Safari tints the status bar from the fixed element at the top edge (Friends gave black, Home grey).
  assert.ok(read('app/layout.js').includes('<body><div className="status-bar-fill" aria-hidden="true" />'));
  assert.ok(css.includes(':root:has(.toolbar-dock) .status-bar-fill { position:fixed; z-index:calc(var(--z-toolbar) - 1); top:0; left:0; right:0;'));
  assert.ok(css.includes(":root[data-resolved-theme='dark']:has(.toolbar-dock) .status-bar-fill { background:#000; }"), 'dark rule outranks the light one');
});
