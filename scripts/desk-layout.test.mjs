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
  assert.ok(app.includes("shelves={[['all', t('homeAllBooks')], ['unread', t('unread')], ['read', t('read')], ['lent', t('lent')], ['borrowed', t('borrowed')]]"));
  assert.ok(app.includes('{embedded && deskSidebar}'), 'profile pages keep the sidebar');
});

test('computers: the Inbox is a mail-style list with the chosen item beside it', () => {
  const social = read('components/preview-social.js');
  assert.ok(social.includes("const inboxSelected = inboxKeys.includes(inboxPick) ? inboxPick : inboxKeys[0] || '';"));
  assert.ok(social.includes('<nav className="inbox-list"') && social.includes('<div className="inbox-pane-detail">'));
  assert.ok(css.includes('.inbox-list { display:none; }'), 'phones show every item in full');
  assert.ok(css.includes('.inbox-mail, .inbox-pane-list, .inbox-pane-detail { display:contents; }'), 'phones see through the panes');
});

test('sidebar from a profile page: windows are stepped back over before the page changes', () => {
  // Closing Inbox and changing page together let the late history step undo the new page.
  const leave = app.slice(app.indexOf('function leaveForLibrary(then) {'), app.indexOf('function deskGo(action) {'));
  assert.ok(leave.includes('history.ignoreNextPop = true;') && leave.includes("window.addEventListener('popstate', arrived);") && leave.includes('window.history.go(-steps);'));
  assert.ok(app.includes("leaveForLibrary(() => { goHome(); action(); router.push('/'); });"));
  assert.ok(app.includes('onHome: () => deskGo(() => {}),') && app.includes('onDiscover: () => deskGo(() => setDiscoverOpen(true)),'));
});

test('computers: you (picture and name) at the bottom of the sidebar; pages use the full width', () => {
  const desk = read('components/desktop-shell.js');
  assert.ok(desk.includes('className="desk-me-link"') && desk.includes('{me.avatar}<span><strong>{me.name}</strong>'));
  assert.ok(!desk.includes("t('navYou')"), 'You moved from the list to the bottom');
  assert.ok(!css.includes('calc((100% - 960px) / 2)') && !css.includes('calc((100% - 640px) / 2)') && !css.includes('calc((100% - 1100px) / 2)'));
  assert.ok(css.includes('grid-template-areas:"hero hero" "head actions" "about stats";'), 'profile beside the sidebar');
  assert.ok(css.includes('.inbox-mail { display:grid; flex:1; grid-template-columns:clamp(300px, 26vw, 420px) minmax(0, 1fr); min-height:0; }'));
});

test('computers: Settings has its own section list; the sidebar search has a / shortcut', () => {
  const menu = read('components/account-menu.js'), search = read('components/library-search.js');
  assert.ok(menu.includes('<nav className="settings-nav"') && menu.includes("const [section, setSection] = useState('settings');"));
  assert.ok(css.includes('.settings-backdrop .account-menu-page > [data-settings-section]:not(.is-current) { display:none; }'));
  assert.ok(css.includes('.settings-nav { display:none; }'), 'phones list every section');
  // Stronger than the grouped-list gap:0 rule, which removed the space between the two columns.
  assert.ok(css.includes('.settings-backdrop .settings-page .account-menu.account-menu-page { grid-template-columns:clamp(260px, 17vw, 320px) minmax(0, 880px);') && css.includes('column-gap:clamp(48px, 5vw, 96px);'));
  assert.ok(search.includes("if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;") && search.includes('<kbd className="library-search-key"'));
});

test('computers: every sideways row has ‹ › buttons, since a mouse cannot scroll sideways', () => {
  for (const file of ['components/home-top.js', 'components/discover-page.js', 'components/reader-profile.js']) {
    const source = read(file);
    assert.ok(source.includes('<StripArrows target={strip} t={t} />') && source.includes('ref={strip}') && source.includes('className="strip-wrap"'), file);
  }
  assert.ok(css.includes('.strip-arrows { position:absolute; z-index:2; inset:calc(var(--strip-item-w, 124px) * .75 - 24px) -14px auto;'), 'over the covers, at their middle');
  assert.ok(css.includes('@media (min-width: 801px) and (hover: hover) {\n  .home-row .strip-wrap'), 'touch screens swipe instead');
});

test('Add a book: results in batches, side by side with the form on computers, kept when Add book is pressed again', () => {
  const modal = read('components/book-modal.js');
  assert.ok(modal.includes('const RESULT_BATCH = 8;') && modal.includes('suggestions.slice(0, shownResults)') && modal.includes('className="add-show-more"'));
  assert.ok(modal.includes('if (mode === \'add\' && wideAdd) return shell(<div className="add-split">{addSearch}{editorForm}</div>);'));
  assert.ok(modal.includes('{!wideAdd && <button type="button" className="add-by-hand"'), 'no Add by hand beside the form');
  assert.ok(modal.includes("{mode !== 'add' && <button type=\"button\" className=\"cover-overlay-button\" title={t('findCover')}"), 'Find Cover only when editing');
  assert.ok(app.includes("if (modal === 'add') { setAddSearchRequest((count) => count + 1); return; }"), 'Add book again keeps the search');
  assert.ok(css.includes('.book-modal.book-editor { --app-panel-surface:var(--list-page); background:var(--list-page);'));
});

test('computers: longer rows (36 on Home, 24 per Discover row); the count is part of the title', async () => {
  const { homeRows, DESK_ROW_SIZE } = await import('../lib/home-rows.js');
  const { discoverItemLimit } = await import('../lib/discover.js');
  const books = Array.from({ length: 50 }, (_, i) => ({ id: String(i), created_at: `2026-02-${String((i % 28) + 1).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}`, status: 'owned' }));
  assert.equal(homeRows(books, DESK_ROW_SIZE).recent.length, 36);
  assert.equal(homeRows(books).recent.length, 12, 'phones keep 12');
  assert.equal(discoverItemLimit, 24);
  assert.ok(read('components/home-top.js').includes('<h2>{title}<span className="home-row-count">{books.length}</span></h2>'));
  assert.ok(css.includes('@media (min-width: 2200px) { .auth-welcome { zoom:1.1;'), 'sign in scales up on big screens');
  // The pinned language menu used to cover the card's corner once the page was scaled up.
  assert.ok(css.includes('  .auth-welcome { padding-top:96px; padding-bottom:72px; }'));
  assert.ok(css.includes('.auth-language-control-page { position:fixed; top:24px; right:24px; }') && css.includes('@media (min-width: 801px) and (min-height: 1040px) {\n  .auth-welcome .app-footer { position:fixed; left:0; right:0; bottom:20px; margin:0; }'), 'language in the corner; links pinned to the bottom only where the card fits above them');
});

test('computers: shelves replace the chips, a book panel closes on a page change, Share a book has search and a cover grid', () => {
  assert.ok(css.includes("  /* The sidebar's shelves are the filters on computers, so the chips stay on phones only. */\n  .home-chips { display:none; }"));
  assert.ok(app.includes("['read', t('read')]") && app.includes('if (book.is_read) counts.read += 1; else counts.unread += 1;'));
  assert.ok(app.includes("function closeBookPanel() { if (modal === 'view') closeBookModal(true); }") && app.includes('function goHome() { closeBookPanel();'));
  const pageChange = app.slice(app.indexOf('lastPathRef.current = pathname;'), app.indexOf('window.scrollTo(0, 0);', app.indexOf('lastPathRef.current = pathname;')));
  assert.ok(pageChange.includes("if (modal === 'view') closeBookModal(true);"), 'links to a profile close the book too');
  const social = read('components/preview-social.js');
  assert.ok(social.includes('className="inbox-list-empty"') && social.includes("isShare ? ' is-share' : ''"));
  assert.ok(social.includes('className="social-share-search"') && social.includes('foldSearchText(shareQuery.trim())'));
  assert.ok(css.includes('.social-panel.is-share .social-book-list { display:grid;'));
});

test('favourites: a star on your book page; profile books open the book page (yours, or a preview)', () => {
  const modal = read('components/book-modal.js'), profile = read('components/reader-profile.js');
  assert.ok(modal.includes("{onToggleFavorite && <button type=\"button\" className={favorite ? 'detail-round detail-favorite is-on' : 'detail-round detail-favorite'}"));
  assert.ok(app.includes("onToggleFavorite={modal === 'view' && draft.id && !draft.preview_suggested && !draft.external ? () => toggleFavorite(draft) : undefined}"));
  assert.ok(app.includes("supabase.from('profiles').update({ favorite_book_ids: next }).eq('user_id', userId)") && app.includes('if (!on && before.length >= FAVORITES_LIMIT)'));
  assert.ok(profile.includes("if (self) requestShellWindow('book', { bookId: book.id });") && profile.includes("requestShellWindow('external-book'"));
  assert.ok(app.includes("else if (kind === 'external-book' && event.detail.book?.title) openBookDetail({ external: true, ...event.detail.book });"));
});

test('tours: pinned bars are not scrolled to, and sidebar steps sit beside the sidebar', () => {
  const tour = read('components/onboarding-tour.js');
  assert.ok(tour.includes('if (shouldScroll && !pinned(target)) {'));
  assert.ok(tour.includes("const inSidebar = wide && Boolean(target.closest('.desk-sidebar'));"));
});

test('Discover has no pick card; clicking the open book again closes its side panel', () => {
  const source = read('components/discover-page.js');
  assert.ok(!source.includes('discover-pick') && !css.includes('.discover-pick'));
  assert.ok(app.includes("if (modal === 'view' && !mobileTourLayout && book?.id && draft.id === book.id) { closeBookModal(true); return; }"));
});

test('unslop pass: quiet status text, no all-caps labels, no sparkles, one title place on computers', () => {
  const card = read('components/book-card.js');
  assert.ok(card.includes("{book.is_read && <span className=\"badge read\">{t('read')}</span>}") && !card.includes("'badge unread'"), 'Unread carries no chip');
  assert.ok(card.includes('className="badge quiet borrowed"') && css.includes('.badges > .badge.quiet.quiet {'));
  for (const file of ['app/globals.css', 'app/app-consistency.css', 'app/book-experience.css', 'app/feedback.css', 'app/social-preview.css']) {
    const sheet = read(file).replace(/\.titled-cover-text small \{[^}]*\}/, '');
    assert.ok(!sheet.includes('uppercase'), `${file}: sentence case labels`);
  }
  for (const file of ['components/book-modal.js', 'components/getting-started.js', 'components/library-highlights.js', 'components/library-panels.js']) assert.ok(!read(file).includes('Sparkles'), file);
  assert.ok(css.includes('.social-panel:is(.is-friends, .is-inbox) .social-heading h2 { margin:0; font-size:34px; line-height:1.05; }') && css.includes('.discover-head h1 { padding-right:0; font-size:34px; }'));
  assert.ok(css.includes('.settings-backdrop .settings-heading > .icon-button:last-child { display:none; }'), 'the sidebar replaces ✕ on computers');
});
