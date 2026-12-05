import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isProfileHandle, profileCoverSrc, profileImageUrl, profileLanguage, profileLibraryQuery, profileNextOffset, profilePath } from '../lib/profile/view.js';
import { createTranslator } from '../lib/i18n.js';
import { appSource } from './app-source.mjs';

// Line endings depend on the checkout (Git may write CRLF on Windows); the checks read LF.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const migration = read('supabase/migrations/20261107000000_reader_profiles.sql');
const owner = '11111111-1111-4111-8111-111111111111', book = '22222222-2222-4222-8222-222222222222', version = 'a'.repeat(32);

test('every profile shares one layout; only the buttons differ between yours and a friend', () => {
  const page = read('app/(shell)/u/[username]/page.js');
  const body = page.slice(page.indexOf('// One layout for every profile'));
  // Banner, head, counts, buttons, favourites, library: always in this order, never in a branch per relation.
  const order = ['className="profile-hero"', 'className="profile-head"', 'className="profile-stats"', 'className="profile-actions"', '<ProfileShelfRow', 'className="profile-library-head"'].map((needle) => body.indexOf(needle));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), order.join(','));
  assert.equal(body.split('className="profile-hero"').length, 2);
  // Own page: Share + gear on the banner, Edit profile + Share below. Others: Back, Search, ⋯; friend actions below.
  assert.ok(body.includes('{!self && <ProfileBackButton') && body.includes('{self && <ProfileSettingsButton') && body.includes('<ProfileShareMenu {...menu} icon="more" />'));
  assert.ok(body.includes('{self && <ProfileEditButton') && body.includes('{friend && <ProfileShareBookButton') && body.includes('<ProfileShareMenu {...menu} trigger="wide" />'));
  // Privacy is unchanged: favourites, library and bio still need full access; the library still needs libraryVisible.
  assert.ok(body.includes('{full && profile.favorites?.length > 0 && <ProfileShelfRow') && body.includes('{profile.libraryVisible\n            ? <ProfileLibrary'));
  const profile = read('components/reader-profile.js');
  assert.ok(profile.includes('className="profile-read-tick"') && profile.includes('<ul ref={strip} className="profile-strip">') && profile.includes('<FullPage title={title} count={books.length}'));
  const css = read('app/app-consistency.css');
  assert.ok(css.includes('background:#1c9a52;') && css.includes('.reader-profile-page:has(> .profile-hero) > .profile-topbar { display:none; }'));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['profileSeeAll', 'profileShowLess', 'profileShare', 'profileMoreActions']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('profile links only accept username characters', () => {
  assert.equal(profilePath('ada.reads'), '/u/ada.reads');
  assert.equal(profilePath('Ömer_1'), `/u/${encodeURIComponent('Ömer_1')}`);
  assert.equal(profilePath('Old name <3'), '/u/Old%20name%20%3C3');
  for (const bad of ['', 'a/b', '../x', ' padded', 'a?b', 'x'.repeat(33), null]) assert.equal(isProfileHandle(bad), false, String(bad));
});

test('profile images need a valid owner, kind and revision; external https covers pass through', () => {
  assert.equal(profileImageUrl({ owner, kind: 'avatar', version }), `/api/profile/image?owner=${owner}&kind=avatar&v=${version}`);
  assert.equal(profileImageUrl({ owner, kind: 'cover', version }), '');
  assert.equal(profileImageUrl({ owner: 'x', kind: 'avatar', version }), '');
  assert.equal(profileCoverSrc({ id: book, cover_url: 'https://covers.openlibrary.org/b/id/1-L.jpg' }, owner), 'https://covers.openlibrary.org/b/id/1-L.jpg');
  assert.equal(profileCoverSrc({ id: book, cover_url: 'http://insecure.example/c.jpg' }, owner), '');
  assert.ok(profileCoverSrc({ id: book, cover_revision: version }, owner).startsWith('/api/profile/image?'));
});

test('language comes from the browser, English otherwise; pages continue after 48 books', () => {
  assert.equal(profileLanguage('tr-TR,tr;q=0.9,en;q=0.8'), 'tr');
  assert.equal(profileLanguage('fr-FR,de;q=0.7'), 'de');
  assert.equal(profileLanguage(''), 'en');
  const books = Array.from({ length: 48 }, (_, index) => ({ id: `id-${index}` }));
  assert.equal(profileNextOffset(books, 48), 96);
  assert.equal(profileNextOffset(books.slice(0, 10), 0), null);
  // Filters are clamped to what the RPC accepts.
  assert.deepEqual(profileLibraryQuery({ read: 'x', q: '  dune  ', sort: 'drop table', offset: -4 }), { read_filter: 'all', search: 'dune', sort_by: 'recent', page_offset: 0 });
  assert.deepEqual(profileLibraryQuery({ read: 'unread', sort: 'author', offset: 96 }), { read_filter: 'unread', search: '', sort_by: 'author', page_offset: 96 });
  assert.equal(profileImageUrl({ owner, kind: 'banner', version }), `/api/profile/image?owner=${owner}&kind=banner&v=${version}`);
});

test('profiles stay private by default and only expose safe book fields', () => {
  assert.match(migration, /profile_public boolean not null default false/);
  assert.match(migration, /check \(char_length\(bio\) <= 280\)/);
  assert.match(migration, /check \(cardinality\(favorite_book_ids\) <= 4\)/);
  // Signed out and not public: nothing at all.
  assert.match(migration, /when reader_id is not null then 'limited'\n  else null end/);
  // Friends' libraries still follow the per-friend sharing choice.
  assert.match(migration, /social_private\.library_visible_to\(owner_id, reader_id\)/);
  const bookFields = migration.slice(migration.indexOf('create function social_private.profile_book'), migration.indexOf('create function public.reader_profile('));
  for (const hidden of ['lent_to', 'notes', 'cover_path\',', 'isbn']) assert.ok(!bookFields.includes(`'${hidden}`), hidden);
  // A signed-out viewer gets false, never NULL (NULL slipped past `if not ...` checks).
  const fix = read('supabase/migrations/20261107000100_reader_profiles_null_viewer.sql');
  assert.match(fix, /select coalesce\(owner_id is not null and \(/);
  assert.match(fix, /\(reader_id is not null and reader_id = owner_id\)/);
  assert.match(migration, /grant execute on function public\.profile_asset\(uuid,uuid,text,uuid\) to service_role;/);
  assert.ok(!/profile_asset[^;]*to anon/.test(migration));
});

test('the page, its routes and the settings are wired up and translated', () => {
  const page = read('app/(shell)/u/[username]/page.js'), app = appSource(), social = read('components/preview-social.js');
  assert.ok(page.includes("client.rpc('reader_profile', { handle })"));
  assert.ok(page.includes("robots: { index: false, follow: false }"));
  assert.ok(read('app/api/profile/image/route.js').includes("asset.public ? 'public, max-age=3600, s-maxage=86400' : 'private, max-age=3600'"));
  const editor = read('components/reader-profile-editor.js');
  assert.ok(editor.includes("supabase.from('profiles').update(update).eq('user_id', profile.userId)"));
  assert.ok(editor.includes('upload(uploaded, await bannerBlob(banner.file)'));
  assert.ok(app.includes("if (!['profile', 'settings'].includes(open)) return;"));
  // Your picture and name in the account menu open your profile page.
  assert.ok(app.includes(`className="account-menu-avatar-link" aria-label={t('viewProfile')}`));
  // The page's bar: Your library left, logo centred, Settings right (Sign in when signed out).
  assert.ok(page.includes('<ProfileTopBar viewer={viewer} t={t} />'));
  assert.ok(page.includes('className="soft-button profile-topbar-library"') && page.includes("<ProfileSettingsButton label={t('settingsTitle')} />") && page.includes('className="primary-button profile-topbar-signin"'));
  assert.ok(!app.includes("t('menuClearCache')"));
  assert.ok(social.includes('<Link className="social-person-link" href={profilePath(user.username)}'));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['profileBio', 'profileFavorites', 'profilePublic', 'profilePublicHint', 'profileFriendsOnlyHint', 'profileNotFound', 'profileLibraryPrivate', 'profileLimited', 'profileAddFriend', 'viewProfile', 'profileBooksLoadFailed', 'profileBanner', 'profileShowQr', 'profileShareFriendsOnly', 'profileThisYear', 'profileFavoriteBooks', 'profileSortLabel', 'profileNoMatches', 'accountSettings']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});

test('the banner migration keeps the access checks and only stores files in the owner folder', () => {
  const banners = read('supabase/migrations/20261107000200_reader_profile_banners.sql');
  assert.match(banners, /check \(banner_path = '' or banner_path like user_id::text \|\| '\/%'\)/);
  assert.match(banners, /not social_private\.profile_library_visible\(owner, viewer\)/);
  assert.match(banners, /grant execute on function public\.reader_profile_books\(text,text,text,text,integer\) to anon, authenticated;/);
  // Search text is escaped for LIKE and bounded.
  assert.match(banners, /char_length\(coalesce\(search,''\)\) > 80/);
  assert.ok(banners.includes("'%','\\%'") && banners.includes("'_','\\_'"));
});
