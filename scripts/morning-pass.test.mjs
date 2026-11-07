import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foldSearchText } from '../lib/search-fold.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('components/bookshelf-app.js'), social = read('components/preview-social.js');
const consistency = read('app/app-consistency.css'), preview = read('app/social-preview.css');

test('library search folds Turkish i forms, German ß, accents and keeps any script', () => {
  const matches = (title, typed) => foldSearchText(title).includes(foldSearchText(typed));
  assert.ok(matches('İnce Memed', 'ince'));
  assert.ok(matches('Kırmızı Saçlı Kadın', 'KIRMIZI sacli'));
  assert.ok(matches('THE IDIOT', 'ıdıot'));
  assert.ok(matches('Die Straße', 'strasse'));
  assert.ok(matches('Фёдор Достоевский', 'достоевский'));
  assert.equal(foldSearchText('50%_off!'), '50 off');
  assert.ok(app.includes('const normalizeSearchText = foldSearchText;'));
});

test('profile search folds the same way in the database (migration written)', () => {
  const sql = read('supabase/migrations/20261107000300_profile_search_folding.sql');
  assert.match(sql, /create or replace function social_private\.fold_search_text/);
  assert.match(sql, /strpos\(social_private\.fold_search_text\(coalesce\(b\.title,''\) \|\| ' ' \|\| coalesce\(b\.author,''\)\), term\) > 0/);
  assert.match(sql, /not social_private\.profile_library_visible\(owner, viewer\)/);
});

test('the feed clips sideways without becoming a scroll box', () => {
  assert.ok(preview.includes('.library-highlights{max-width:100%;overflow-x:clip;overflow-y:visible}'));
});

test('Book Detail facts grow with the cover, never below 14px; Send matches the comment box', () => {
  assert.ok(consistency.includes('--detail-fact-size:clamp(14px, calc(var(--detail-cover-w) * .052), 18px)'));
  const book = read('app/book-experience.css');
  assert.ok(book.includes('.community-composer { display:flex; gap:8px; align-items:stretch; margin-top:12px; }'));
});

test('list view keeps Read/Unread on the right; Share keeps Previous beside Continue', () => {
  assert.ok(consistency.includes('.book-card.list .badges > :is(.badge.read, .badge.unread) { order: 99; }'));
  assert.ok(preview.includes('.social-share-footer>div:not(.social-share-footer-actions){display:grid'));
});

test('readers in Inbox and Friends search link to their profiles', () => {
  assert.ok(social.includes("{profileLink(person(id))}<div className=\"social-row-actions\"><button className=\"soft-button social-accept\""));
  assert.ok(social.includes('{results.map(user=><article className="social-friend" key={user.id}>{profileLink(user)}'));
});

test('re-sorting shuffles the library, friends and profile books into place', () => {
  const hook = read('lib/ui/reorder-animation.js');
  assert.match(hook, /prefers-reduced-motion: reduce/);
  assert.ok(app.includes('useReorderAnimation(libraryViewRef, sortBy);') && app.includes('data-flip-id={book.id}'));
  assert.ok(social.includes('useReorderAnimation(friendsListRef,friendOrder)'));
  assert.ok(read('components/reader-profile.js').includes("useReorderAnimation(grid, books.map((book) => book.id).join(','))"));
});

test('phones: profile name row, sort row, counts between rules, share menu inside the screen', () => {
  const phone = consistency.slice(consistency.indexOf('@media (max-width: 760px) {'));
  assert.ok(phone.includes('.profile-name-row { flex-wrap:nowrap; }'));
  assert.ok(phone.includes('.profile-library-search { order:3; flex:1 1 100%; }'));
  assert.ok(phone.includes('border-bottom:1px solid var(--room-edge); }'));
  assert.ok(phone.includes('.profile-share-menu { position:fixed; top:auto; left:12px; right:12px;'));
});
