import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = read('components/bookshelf-app.js');
const css = read('app/app-consistency.css');

test('computers: a book opens as a panel beside the library, which stays scrollable', () => {
  assert.ok(css.includes('.modal-backdrop:has(> .book-detail) { inset:0 0 0 auto; width:var(--desk-panel-w);'));
  assert.ok(css.includes('pointer-events:none; }') && css.includes('.modal-backdrop > .book-modal.book-detail { pointer-events:auto;'));
  assert.ok(css.includes('body:has(.modal-backdrop > .book-detail) .has-desk { margin-right:var(--desk-panel-w); }'));
  // No scroll lock for the panel; phones still lock behind their full-screen book page.
  assert.ok(app.includes("const bookPanel = modal === 'view' && !mobileTourLayout;") && app.includes('if ((!modal || bookPanel) &&'));
});

test('computers: the sidebar shelves filter Home and light up only there', () => {
  assert.ok(app.includes("active: deskPlace === 'home' && homeChip === id,"));
  assert.ok(app.includes("shelves={[['all', t('homeAllBooks')], ['unread', t('unread')], ['lent', t('lent')], ['borrowed', t('borrowed')]]"));
  assert.ok(app.includes('{embedded && deskSidebar}'), 'profile pages keep the sidebar');
});

test('computers: the Inbox is a mail-style list with the chosen item beside it', () => {
  const social = read('components/preview-social.js');
  assert.ok(social.includes("const inboxSelected = inboxKeys.includes(inboxPick) ? inboxPick : inboxKeys[0] || '';"));
  assert.ok(social.includes('<nav className="inbox-list"'));
  assert.ok(css.includes('.inbox-list { display:none; }'), 'phones show every item in full');
  assert.ok(css.includes(':not(.is-selected) { display:none; }'));
});
