import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eligibleDailyBooks, lockDailyBook } from '../lib/daily-book.js';
import { discoveryModules } from '../lib/discovery-modules.js';
import { createTranslator } from '../lib/i18n.js';
import { has } from './source-text.mjs';
import { appSource } from './app-source.mjs';

const app = appSource();
const social = readFileSync(new URL('../components/preview-social.js', import.meta.url), 'utf8');
const book = (id, extra = {}) => ({ id, title: `Book ${id}`, author: 'Author', is_read: false, status: 'owned', ...extra });

test('the feed never picks a lent or borrowed book', () => {
  const books = [book('a', { status: 'lent' }), book('b', { status: 'borrowed' }), book('c')];
  assert.deepEqual(eligibleDailyBooks(books).map((item) => item.id), ['c']);
  // A pick that has since been lent is replaced.
  const lock = lockDailyBook(books, 'u', '2026-11-06', { user_id: 'u', local_date: '2026-11-06', selected_book_id: 'a' }, null);
  assert.equal(lock.selected_book_id, 'c');
  const modules = discoveryModules({ dailyBook: books[2], books: [...books, book('d', { is_read: true, status: 'lent' })], dateKey: '2026-11-06' });
  assert.deepEqual(modules.map((item) => item.id), ['today']);
});

test('the feed shows only Read or Unread', () => {
  assert.ok(app.includes('renderBadges={book => <Badges book={book} compact readOnly t={t} />}'));
  assert.ok(app.includes('badges={dailyBook ? <Badges book={dailyBook} compact readOnly t={t} /> : null}'));
});

test('filters: My Library is every book, Ownership has Owned, Lent and Borrowed', () => {
  assert.ok(app.includes("{ id: 'all', name: 'My Library', icon: Library, kind: 'system', group: 'show' },"));
  assert.ok(!app.includes("{ id: 'library', name: 'My Library'"));
  assert.ok(app.includes("(activeTab === 'owned' && book.status !== 'borrowed' && book.status !== 'suggested' && !book.preview_suggested)"));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['filterOwned', 'filterGroupOwnership', 'myLibrary']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('phones: the tour opens the filter sheet, then walks the bottom bar left to right', () => {
  assert.ok(app.includes("{ target: 'arrange-menu', fallbackTarget: 'arrange', title: t('tourChipsTitle'), body: t('tourChips') },"));
  assert.ok(app.includes("if (tourActive && tourTarget === 'arrange-menu') {"));
  const order = ["{ target: 'tab-inbox'", "{ target: 'tab-add'", "{ target: 'tab-friends'", "{ target: 'tab-profile'"].map((needle) => app.indexOf(needle));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), 'Inbox bell, Add Book, Friends, You');
  const bar = readFileSync(new URL('../components/mobile-tab-bar.js', import.meta.url), 'utf8');
  for (const target of ['tab-home', 'tab-discover', 'tab-friends', 'tab-add', 'tab-profile']) assert.ok(bar.includes(`data-tour="${target}"`), target);
  // The Inbox is a bell in the phone header now.
  assert.ok(app.includes('className="filter-menu-button toolbar-bell"') && app.includes('data-tour="tab-inbox"') && !bar.includes('tab-inbox'));
  assert.ok(app.includes('data-tour="arrange"'));
});

test('Friends and Inbox tours have three steps each, every target on the page', () => {
  assert.ok(app.includes("case 'friends': return [step('friends-search', 'contextTourFriends'), step('friends-visibility', 'contextTourFriendsVisibility', 'friends-list'), step('friends-actions', 'contextTourFriendsActions', 'friends-list')];"));
  assert.ok(app.includes("case 'inbox': return [step('inbox-requests', 'contextTourInbox', 'inbox-feed'), step('inbox-feed', 'contextTourInboxBooks'), step('inbox-actions', 'contextTourInboxAdd', 'inbox-feed')];"));
  for (const target of ['friends-search', 'friends-list', 'friends-visibility', 'friends-actions', 'inbox-requests', 'inbox-feed', 'inbox-actions']) assert.ok(has(social, `data-tour="${target}"`), target);
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['contextTourFriendsVisibility', 'contextTourFriendsActions', 'contextTourInboxBooks', 'contextTourInboxAdd', 'tourHub']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('Share keeps every step; a chosen friend or book is preselected, never skipped', () => {
  assert.ok(has(social, "const shareStages=['book','friend','message'];const shareStageIndex"));
  assert.ok(has(social, "setSelectedFriend(panel.friendId||'');setShareMessage('');setShareStage(booksLocked?'friend':'book')"));
});

test('an empty Friends list or Inbox shows an example row (not pressable) while its tour runs', () => {
  assert.ok(app.includes("tourExample={['friends', 'inbox'].includes(contextTour) ? contextTour : null}"));
  assert.ok(has(social, "(friendsExample?[exampleReader]:friends).map(friendAvatar)") && has(social, "{...example?{inert:true}:holdProps(user.id)}"));
  assert.ok(has(social, "shownRequests=tourExample==='inbox'&&!state.requests.length?[EXAMPLE_READER]:state.requests"));
  assert.ok(has(social, "inert={item.example||undefined}") && has(social, "inert={id===EXAMPLE_READER||undefined}"));
  // Real lists win: the example only fills an empty one.
  assert.ok(has(social, "inboxExample=tourExample==='inbox'&&!state.inbox.length"));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['tourExampleReader', 'tourExampleNote']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});
