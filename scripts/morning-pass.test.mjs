import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foldSearchText } from '../lib/search-fold.js';
import { has } from './source-text.mjs';
import { appSource } from './app-source.mjs';

// Line endings depend on the checkout (Git may write CRLF on Windows); the checks read LF.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = appSource(), social = read('components/preview-social.js');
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

test('Book page: centred 150px cover, grouped Details list; Send is inside the comment box', () => {
  assert.ok(consistency.includes('.book-detail .book-detail-hero .book-detail-cover .book-cover.large { width:150px; height:225px;'));
  assert.ok(consistency.includes('.book-detail .detail-group { margin:0; overflow:hidden; border-radius:16px; background:var(--list-card); }'));
  assert.ok(!consistency.includes('--detail-fact-size'), 'the old cover-beside-facts grid is gone');
  const book = read('app/book-experience.css');
  assert.ok(book.includes('.community-composer .community-send { position:absolute; right:5px; bottom:5px;'));
  assert.ok(book.includes('.community-composer-field textarea { padding-right:48px; }'));
  assert.match(read('components/book-community.js'), /community-composer-field">\s*<textarea[^]*community-send/);
});

test('list view keeps Read/Unread on the right; Share keeps Previous beside Continue', () => {
  assert.ok(consistency.includes('.book-card.list .badges > :is(.badge.read, .badge.unread) { order: 99; }'));
  assert.ok(preview.includes('.social-share-footer>div:not(.social-share-footer-actions){display:grid'));
});

test('readers in Inbox and Friends search link to their profiles', () => {
  assert.ok(has(social, "{profileLink(person(id))}<span className=\"social-request-text\">{t('socialWantsFriends')}</span><div className=\"social-row-actions\"><button className=\"soft-button social-accept\""));
  assert.ok(has(social, '{results.map(user=><article className="social-friend" key={user.id}>{profileLink(user)}'));
});

test('re-sorting and filtering shuffle the library, friends and profile books into place', () => {
  const hook = read('lib/ui/reorder-animation.js');
  assert.match(hook, /prefers-reduced-motion: reduce/);
  assert.ok(app.includes('useReorderAnimation(libraryViewRef, `${sortBy}|${activeTab}|${readFilter}|${typeFilter}`);') && app.includes('data-flip-id={book.id}'));
  assert.ok(has(social, 'useReorderAnimation(friendsListRef,friendOrder)'));
  assert.ok(read('components/reader-profile.js').includes("useReorderAnimation(grid, books.map((book) => book.id).join(','))"));
});

test('phones: profile search opens from the banner, share menu opens under its button', () => {
  assert.ok(consistency.includes('.profile-library-search { display:none; order:3; flex:1 1 100%; }') && consistency.includes('.profile-library-search.is-open { display:flex; }'));
  assert.ok(consistency.includes('.profile-share-menu { position:absolute; z-index:30; top:calc(100% + 6px); right:0;'));
});

test('profile header: 88px picture on the left over the banner, three-line bio, favourites row, three-column grid', () => {
  const page = read('app/(shell)/u/[username]/page.js');
  assert.ok(page.indexOf('className="profile-hero"') < page.indexOf('className="profile-head"'));
  assert.ok(consistency.includes('.profile-head { position:relative; z-index:1; display:flex; align-items:flex-end; gap:14px; margin-top:-56px;'));
  assert.ok(consistency.includes('width:88px; height:88px;') && consistency.includes('box-shadow:0 0 0 4px var(--profile-bg);'));
  assert.ok(consistency.includes('-webkit-line-clamp:3; margin:0; font-size:14px;'));
  assert.ok(consistency.includes('.profile-strip > .profile-book { flex:none; width:108px;'));
  assert.ok(consistency.includes('.profile-book-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:16px 12px;'));
});

test('one search bar everywhere; profile menu matches the library menu', () => {
  // The favourites picker (a pop-up from an empty slot) uses the same search bar.
  assert.match(read('components/reader-profile-editor.js'), /<span className="search-filter"><Search size=\{18\} \/><input autoFocus/);
  assert.match(read('components/reader-profile.js'), /profile-library-search search-filter/);
  assert.ok(has(social, '<span className="search-filter"><Search size={18}/>'));
  assert.ok(consistency.includes('a.account-menu-row, a.account-menu-row:hover { text-decoration:none; }'));
});

test('phones: bottom bar on every signed-in page, profile pages open the app windows in place', () => {
  const bar = read('components/mobile-tab-bar.js'), page = read('app/(shell)/u/[username]/page.js');
  assert.ok(bar.includes('data-tour="tab-add" onClick={tap(onAdd)}') && bar.includes('className="mobile-tab-avatar"'));
  assert.ok(app.includes('{embedded && children}') && app.includes('<MobileTabBar'));
  // One app stays loaded across the library and profiles, so switching pages never reloads.
  const layout = read('app/(shell)/layout.js');
  assert.ok(layout.includes('<BookshelfApp') && layout.includes('{children}') && !page.includes('BookshelfApp'));
  assert.ok(app.includes("const embedded = Boolean(pathname) && pathname !== '/';"));
  assert.match(read('components/profile-settings-button.js'), /requestShellWindow\('settings'\)/);
  // Sort and View moved out of the filter menu into their own button.
  assert.ok(!app.includes('mobile-menu-controls') && app.includes('<FilterSheet'));
  // Phone grid rows fit their own cards; the Username row stays on one line; the bio opens on tap.
  assert.ok(consistency.includes('@media (max-width: 800px) { .library-view.medium { grid-auto-rows: auto; } }'));
  assert.ok(consistency.includes('.profile-modal label.account-row-field { display:flex;'));
  assert.ok(consistency.includes('.profile-bio.is-open { display:block; overflow:visible; -webkit-line-clamp:unset; }'));
});

test('phones: glass bar is Home, Discover, Add, Friends, You and shrinks while scrolling down', () => {
  const bar = read('components/mobile-tab-bar.js');
  const order = ['tab-home', 'tab-discover', 'tab-add', 'tab-friends', 'tab-profile'].map((target) => bar.indexOf(`data-tour="${target}"`));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), order.join());
  assert.ok(bar.includes("className={small ? 'mobile-tabbar is-small' : 'mobile-tabbar'}") && bar.includes("{ passive: true }") && bar.includes('requestAnimationFrame'));
  assert.ok(consistency.includes('.mobile-tabbar.is-small { left:max(50px, env(safe-area-inset-left)); right:max(50px, env(safe-area-inset-right)); height:46px;'));
  assert.ok(consistency.includes('backdrop-filter:blur(20px) saturate(1.6);') && consistency.includes('{ .mobile-tabbar { transition:none; } }'));
  assert.ok(app.includes("discoverOpen ? 'discover' : 'home'") && app.includes('<DiscoverPage t={t} books={books} dailyBook={dailyBook}'));
});

test('Settings page: three-way appearance switch, language dropdown, from the gear and the menu', () => {
  assert.ok(app.includes('<div className="theme-switch" role="radiogroup" aria-label={t(\'appearance\')}>'));
  assert.ok(app.includes('<Dropdown className="account-setting-dropdown"'));
  assert.ok(app.includes('<AccountMenu variant="page" onClose={closeSettings}'));
  assert.ok(!app.includes("view === 'appearance'") && !app.includes("view === 'language'"));
  assert.match(read('components/profile-settings-button.js'), /requestShellWindow\('settings'\)/);
  assert.ok(read('components/mobile-tab-bar.js').includes('<Link href={profileHref}'));
});

test('location picks the app language: Türkiye Turkish, German-speaking countries and the Netherlands German, else English', async () => {
  const { countryAppLanguage, countryDefaultLanguage } = await import('../lib/book-search/country.js');
  assert.equal(countryAppLanguage('TR'), 'tr');
  for (const code of ['DE', 'AT', 'CH', 'NL']) assert.equal(countryAppLanguage(code), 'de', code);
  for (const code of ['FR', 'US', 'JP', '']) assert.equal(countryAppLanguage(code), 'en', code);
  assert.equal(countryDefaultLanguage('NL'), '', 'book search keeps its own defaults');
  assert.ok(app.includes("fetch('/api/country', { cache: 'no-store' })\n      .then((response) => (response.ok ? response.json() : null))"));
});

test('comments have their own ruled section; menus dim the page; the phone bar sits under menus', () => {
  // Comments heading: serif "Comments · N" with a muted See all (redesign), no ruled eyebrow.
  assert.ok(consistency.includes('.book-detail :is(.detail-group-section > h3, .community-heading > h3) { margin:0; padding:22px 4px 8px; font:600 19px/1.2 var(--font-display);'));
  assert.ok(consistency.includes('.menu-dismiss-backdrop, .filter-dismiss-backdrop, .book-menu-dismiss-backdrop { background:rgba(29, 29, 29, .22); }'));
  assert.ok(consistency.includes('.mobile-tabbar { position:fixed; z-index:calc(var(--z-toolbar) - 2);'));
});

test('Read / Unread live in the sort menu; Cover rows fit their cards; one page size; header Back in Settings', () => {
  assert.ok(app.includes("section: t('filterGroupReading'), selected: readFilter === value"));
  assert.ok(!app.includes("{ id: 'read', name: 'Read'"));
  assert.ok(read('components/dropdown.js').includes('const chosen = option.selected ?? option.value === value;'));
  assert.ok(consistency.includes('.library-view.cover { grid-auto-rows: auto; }'));
  assert.ok(app.includes('function bookPageSize() {\n  return 120;\n}'));
  assert.ok(app.includes("{view === 'country' ? t('countryRegion') : t('settingsTitle')}"));
  assert.ok(app.includes("{(profileView !== 'main' || fromSettings) && <button type=\"button\" className=\"icon-button soft settings-back\""));
  assert.ok(app.includes("case 'add': return [step('add-cover', 'contextTourAddCover'), step('add-fields', 'contextTourAdd')];"));
  assert.ok(read('components/reader-profile.js').includes('export function ProfileBio({ text })'));
});

test('opening a profile shows its loading screen at once and loads the data in one round trip', () => {
  assert.ok(read('app/(shell)/u/[username]/loading.js').includes('aria-busy="true"'));
  const page = read('app/(shell)/u/[username]/page.js');
  assert.ok(page.includes("const [viewerResult, result, booksResult] = await Promise.all(["));
  assert.ok(page.includes("if (!profile?.libraryVisible) return { profile, books: [], viewer };"));
});

test('phones: tapping your picture on your own profile closes what is open; the profile bar starts with the logo', () => {
  assert.ok(app.includes('if (safeDecodePath(pathname) !== profilePath(username)) return;'));
  assert.ok(has(read('components/mobile-tab-bar.js'), 'onClick={event => { lightHaptic(); onProfile?.(event); }}'));
  assert.ok(consistency.includes('.profile-topbar > .profile-topbar-side:first-child { display:none; }'));
});

test('a broken %-escape in the address cannot crash the app; profile pages respect pending account setup', () => {
  assert.ok(!app.includes('decodeURIComponent(pathname)') && app.includes('function safeDecodePath('));
  assert.ok(app.includes("if (!embedded || !session?.user || hydrationState !== 'ready' || accountSetupPending) return undefined;"));
});

test('friend cards and the profile menu: open profile, Shared/Hidden, View Library, share a book, QR image, unfriend; eight favourites', () => {
  assert.ok(has(social, "consthref=social.live&&!example?profilePath(user.username):'';") && has(social, '<Link className="social-avatar-link" href={href}'));
  assert.ok(has(social, "act({type:'confirm-remove',id:user.id})") && has(social, "openPanel({kind:'pick-book',friendId:user.id})"));
  const profile = read('components/reader-profile.js');
  const order = ["'profileShareBook'", "'profileShareLinkItem'", "'profileShareQrItem'", "t('profileUnfriend')"].map((needle) => profile.indexOf(needle));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), 'Share a book, link, QR, Unfriend');
  assert.ok(profile.includes('navigator.share({ files: [file], title: document.title })'));
  assert.ok(app.includes("else if (kind === 'unfriend' && social.active && event.detail.userId) {"));
  assert.ok(read('components/reader-profile-editor.js').includes('export const FAVORITES_LIMIT = 64;'));
  assert.ok(read('supabase/migrations/20261205000100_profile_favorites_sixty_four.sql').includes('check (cardinality(favorite_book_ids) <= 64)'));
  assert.ok(read('supabase/migrations/20261107000400_profile_favorites_eight.sql').includes('check (cardinality(favorite_book_ids) <= 8)'));
  assert.ok(consistency.includes('.profile-stats { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); margin:0 16px 14px; border-radius:16px;'));
});

test('computers: one sidebar (search, places, shelves, friends, Add book); search suggests and filters on Enter', () => {
  const desk = read('components/desktop-shell.js'), search = read('components/library-search.js');
  assert.ok(app.includes('<DeskSidebar') && app.includes("search={<LibrarySearch variant=\"desktop\" {...searchProps} placeholder={t('deskSearchLibrary')} />}") && !app.includes('<DesktopHeader'));
  assert.ok(desk.includes('className="desk-sidebar"') && desk.includes('className="desk-add-button"') && desk.includes('className="desk-settings-button"'));
  assert.ok(search.includes("if (event.key === 'Enter') {") && search.includes('onSubmit(value);'));
  assert.ok(app.includes('onSubmit: (value) => setSearchText(value.trim()),') && search.includes('if (found.length === 6) break;'));
  assert.ok(consistency.includes('.has-desk .toolbar-dock { display:none; }') && consistency.includes('.desk-sidebar { display:none; }'));
  assert.ok(consistency.includes('.social-friend-menu.dropdown-popover button { display:flex; justify-content:flex-start;'));
});

test('computer tour: down the sidebar, then the chip row once and the books; search ring wraps the magnifier', () => {
  const tour = app.slice(app.indexOf('if (!mobileTargets) return ['), app.indexOf('// Phones: the filter menu, search and Sort & View'));
  const order = ['search,', "'desk-discover'", "'desk-inbox'", "'profile'", "'add-book'", "'filters-menu'", '...library'].map((needle) => tour.indexOf(needle));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])));
  assert.ok(!tour.includes("'sort'") && !tour.includes("'view-switcher'"));
  assert.ok(consistency.includes('.library-search-desktop:focus-within { border-radius:999px; box-shadow:'));
});

test('phones: the top-right button opens the filter sheet; groups combine and chips turn off on a second tap', () => {
  assert.ok(app.includes('function FilterSheet({ groups, count, canReset, onReset, onClose, t }) {'));
  assert.ok(app.includes('...deskChipGroups.slice(0, 3),') && app.includes("{ id: 'type', label: t('filterGroupType'), options: typeOptions, onChoose: chooseType }"));
  assert.ok(app.includes("const filtersActive = readFilter !== 'all' || activeTab !== 'all' || typeFilter !== 'all';"));
  assert.ok(consistency.includes('.filter-sheet { display:flex; flex-direction:column;'));
});

test('Back closes the open window first; Inbox buttons show they are working; Share books in the friend menu', () => {
  assert.ok(app.includes("window.history.pushState({ ...window.history.state, liquidOverlay: level }, '');"));
  assert.ok(app.includes('if (social.state.panel) { if (social.state.panelStack?.length) social.back(); else social.close(); }'));
  assert.ok(has(social, "const run=async(key,action)=>{if(pending)return;setPending(key);try{await act(action)}finally{setPending('')}};"));
  assert.ok(has(social, "{t('socialShareBooks')}"));
  assert.ok(read('app/(shell)/u/[username]/loading.js').includes('<div className="profile-head">'));
});

test('tester tools: a movable round button, tabs, and Reset tutorials lives there (not in Settings)', () => {
  const fab = read('components/tester-fab.js'), tools = read('components/tester-tools.js');
  assert.ok(fab.includes("localStorage.setItem(POSITION_KEY, JSON.stringify(clamped))") && fab.includes('if (!state.moved) { onOpen(); return; }'));
  assert.ok(app.includes("<TesterFab label={t('testerTools')}") && app.includes('onReplayTutorial={() => {'));
  assert.ok(!app.includes('onReplayTutorial: embedded ? undefined'));
  assert.ok(tools.includes('role="tablist"') && tools.includes('{tab === "library" && <section'));
});

test('the owner check runs on sign-in (not only from the old account menu); Settings can hide the tester button', () => {
  assert.ok(app.includes('const isFeedbackAdmin = useFeedbackAdmin(session?.user?.id, Boolean(session?.user));'));
  assert.ok(app.includes("&& !testerButtonHidden && modal !== 'tester' && ("));
  assert.ok(app.includes("{t('testerButtonSetting')}") && app.includes('role="switch" aria-checked={testerButtonShown}'));
});

test('Settings: Export in the Settings section; an Admin section only for testers and the owner', () => {
  const settings = app.slice(app.indexOf("<span className=\"menu-section-label\">{t('menuSettings')}</span>"), app.indexOf('<FeedbackMenu onOpenFeedback={onOpenFeedback} t={t} />'));
  assert.ok(settings.indexOf("t('exportLibrary')") < settings.indexOf("t('menuAdmin')"));
  assert.ok(!app.includes("{t('menuLibrary')}") && !settings.includes("t('testerTools')"));
  assert.ok(settings.includes("{onOpenTesterTools && (") && settings.includes("{isFeedbackAdmin && ("));
});

test('links out of an open window (a friend in Friends, View profile in Settings) reach the new page', () => {
  assert.ok(!has(social, "onClick={()=>social.close()}>{identity(user)}</Link>"), 'the page change closes the window, not the link');
  assert.ok(!app.includes('href={profilePath(username)} onClick={onClose}'));
  assert.ok(app.includes('history.leaving = overlayLevel > 0; }') && app.includes('if (history.leaving) { if (overlayLevel === 0) history.leaving = false; return; }'));
});

test('View Library in the friend sheet opens their public page, like their picture', () => {
  assert.ok(has(social, '<Link className="social-view-library" href={profilePath(user.username)} onClick={close}>'));
});

test('the library loading screen has the computer sidebar and the phone bars', () => {
  const skeleton = read('components/loading-skeleton.js');
  assert.ok(skeleton.includes('className="desk-sidebar skeleton-side"') && skeleton.includes('className="mobile-tabbar skeleton-tabbar"'));
  assert.ok(app.includes("['loading', 'ready'].includes(hydrationState) ? 'app-shell has-desk'"));
});

test('password reset: own email box, the reset session opens only the new-password page, then signs out everywhere', () => {
  assert.ok(app.includes('value={resetEmail} onChange={(event) => setResetEmail(event.target.value)}'));
  assert.ok(!app.includes("value={email.includes('@') ? email : ''}"));
  assert.ok(app.includes('const recoveryMode = Boolean(session?.user) && (passwordResetOpen || isRecoverySession(session));'));
  assert.ok(app.includes("if (configured && recoveryMode) {") && app.includes("await signOut('global');"));
  assert.ok(app.includes("return (JSON.parse(json).amr || []).some((entry) => entry?.method === 'recovery');"));
});

test('signing out always ends on the sign-in page; each password box has its own eye; the QR picture loads', () => {
  assert.ok(app.includes("if (window.location.pathname !== '/') window.location.assign('/');"));
  assert.ok(app.includes('visible={newVisible}') && app.includes('visible={confirmVisible}') && !app.includes('function NewPasswordModal('));
  const profile = read('components/reader-profile.js');
  assert.ok(profile.includes("svg.replace('<svg', '<svg xmlns=\"http://www.w3.org/2000/svg\"')") && profile.includes('navigator.share({ files: [file], title: document.title })'));
});

test('narrow phones (or zoomed text): the feed card grows with its text; profile controls stay on one row', () => {
  assert.ok(preview.includes('.shelf-feed-details > .shelf-feed-heading{height:3.9rem;overflow:hidden}'));
  assert.ok(consistency.includes('.profile-library-sort .dropdown-trigger > span { display:none; }'));
});

test('profile picture and banner: position and zoom before use; big photos are compressed, never refused for size', () => {
  const adjuster = read('components/image-adjuster.js');
  assert.ok(adjuster.includes('export async function encodeCanvas(canvas, maxBytes = 900 * 1024)'));
  assert.ok(adjuster.includes("createImageBitmap(file, { imageOrientation: 'from-image' })"));
  assert.ok(app.includes('<ImageAdjuster') && read('components/reader-profile-editor.js').includes('aspect={bannerRatio}'));
  // The picker and the preview copy the public banner's height rule, so the chosen crop is what visitors see.
  const css = read('app/app-consistency.css');
  assert.ok(css.includes('.profile-banner > img { display:block; width:100%; height:auto; aspect-ratio:2.5;'));
  assert.ok(css.includes('  .profile-banner > img, .profile-banner.has-image::after { aspect-ratio:4.5; }'));
  assert.ok(read('components/reader-profile-editor.js').includes('return window.innerWidth >= 801 ? 4.5 : 2.5;'));
  assert.ok(!app.includes("if (file.size > 8 * 1024 * 1024) throw new Error(t('profileImageTooLarge'));"));
});

test('phones: a long profile name ends in … without cutting off y, g or p', () => {
  assert.ok(consistency.includes('padding-block:.1em .2em; margin-block:-.1em -.2em; overflow:hidden;') && consistency.includes('text-overflow:ellipsis; white-space:nowrap; }'));
});

test('the Position step shows the whole photo with an outline of what is kept and the rest dimmed', () => {
  const adjuster = read('components/image-adjuster.js');
  assert.ok(adjuster.includes('className={`image-adjuster-outline ${shape}`}') && adjuster.includes('const containScale = Math.min(stage.width / width, stage.height / height);'));
  assert.ok(consistency.includes('box-shadow:0 0 0 9999px rgba(0, 0, 0, .58);'));
});
