import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SEED_BOOKS, isSampleBook, pickSampleBooks } from '../lib/tester/sample.js';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('the server role may compute books.social_canonical_key', async () => {
  const sql = await read('supabase/migrations/20261106000000_service_role_book_key.sql');
  assert.match(sql, /grant execute on function social_private\.book_text\(text\),\s*social_private\.book_key\(text,text,text,text,text,text,text,text,text\) to service_role;/);
});

test('sample books are recognised, real books never are', () => {
  const rows = pickSampleBooks({ userId: 'u', existingKeys: [], count: SEED_BOOKS.length + 3 });
  assert.ok(rows.every(isSampleBook), 'every sample row, numbered copies too');
  const seed = SEED_BOOKS[0];
  assert.equal(isSampleBook({ title: seed.title, author: seed.author, cover_url: 'https://example.com/mine.jpg' }), false, 'same title, own cover');
  assert.equal(isSampleBook({ title: 'My own book', author: seed.author, cover_url: seed.cover_url }), false);
});

test('owner gets tester tools in safe mode; test friends never do', async () => {
  const server = await read('lib/server/tester.js');
  assert.match(server, /if \(adminId && user\.id === adminId\) return 'owner';/);
  assert.match(server, /if \(safe\) rows = rows\.filter\(isSampleBook\);/);
  assert.match(server, /if \(!safe\) \{\s*must\(await admin\.from\('tags'\)\.delete\(\)/, 'safe reset keeps tags, settings and Terms');
  assert.match(server, /library_visible: true[\s\S]*addSampleBooks\(admin, friendId, TEST_FRIEND_BOOKS/, 'test friend libraries are open and filled');
  const app = await read('components/bookshelf-app.js');
  assert.ok(app.includes('app_metadata?.tester === true || isFeedbackAdmin ? () => {'));
});

test('the checklist animates out and is removed on a timer, not animationend', async () => {
  const card = await read('components/getting-started.js');
  const css = await read('app/app-consistency.css');
  assert.ok(!card.includes("addEventListener('animationend'") && !card.includes('onAnimationEnd'));
  assert.match(card, /setTimeout\(\(\) => setLeaving\(null\)/);
  assert.match(css, /\.getting-started\.is-leaving \{ animation: getting-started-out/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.getting-started \{ animation: getting-started-fade-in/);
});

test('the owner page uses the whole window', async () => {
  const css = await read('app/feedback.css');
  assert.match(css, /\.feedback-admin-shell \{\s*width: auto;\s*margin: 0;/);
});

test('the tour shows the filters (chips on computers, the sheet on phones) and keeps the desktop card centred', async () => {
  const app = await read('components/bookshelf-app.js');
  assert.ok(!app.includes('FILTERS_TOUR_STEP') && app.includes("{ target: 'filters-menu', title: t('tourChipsTitle'), body: t('tourChips') },"));
  assert.ok((await read('components/desktop-shell.js')).includes('data-tour="filters-menu"'));
  assert.ok(app.includes('const left = (window.innerWidth - cardWidth) / 2;'), 'never pinned to the right edge');
  assert.ok(app.includes("menu.style.setProperty('--menu-room'"), 'filter menu fills the room below it');
});

test('checklist celebrates with a centred tick before leaving', async () => {
  const card = await read('components/getting-started.js');
  const css = await read('app/app-consistency.css');
  assert.ok(card.includes('className="getting-started-celebrate"'));
  assert.match(css, /\.getting-started-tick \{[^}]*border-radius: 50%; background: #4f9a6a/);
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*\.getting-started-burst \{ display: none; \}/);
});

test('only nested social views have a back button (Friends and Inbox are pages); X always closes', async () => {
  const social = await read('components/preview-social.js');
  assert.ok(social.includes('{nested&&<button type="button" className="icon-button soft social-heading-back"'));
  assert.ok(social.includes("aria-label={t('socialClose')} onClick={closePanel}><X size={19}/>"));
});

test('owner detail window uses the app flat header', async () => {
  const admin = await read('components/feedback-admin.js');
  const css = await read('app/app-consistency.css');
  assert.ok(admin.includes('<div className="modal-header editor-header">'));
  assert.ok(css.includes(':is(.book-editor, .profile-modal, .feedback-dialog) > .modal-header.editor-header { position:sticky;'));
  assert.ok(!css.includes('.feedback-dialog > header'));
});

test('tour card sits beside a tall target', async () => {
  const app = await read('components/bookshelf-app.js');
  assert.match(app, /const finalTop = beside && fitsBeside \? besideTop : top;/);
});

test('startup: Supabase preconnect, cached profile, country loaded in parallel', async () => {
  const layout = await read('app/layout.js');
  const app = await read('components/bookshelf-app.js');
  assert.ok(layout.includes('<link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />'));
  assert.match(app, /const snapshot = !keepCurrentProfileVisible && !pendingAuthLanguageRef\.current \? readProfileSnapshot\(userId\) : null;/);
  assert.match(app, /return value\?\.onboarding_completed_at \? value : null;/, 'never for accounts still in onboarding');
  assert.match(app, /const countryResult = await \(countryPromise \|\|/);
});
