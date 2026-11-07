import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isProfileHandle, profileCoverSrc, profileCursor, profileImageUrl, profileLanguage, profilePath } from '../lib/profile/view.js';
import { createTranslator } from '../lib/i18n.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261107000000_reader_profiles.sql');
const owner = '11111111-1111-4111-8111-111111111111', book = '22222222-2222-4222-8222-222222222222', version = 'a'.repeat(32);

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
  const books = Array.from({ length: 48 }, (_, index) => ({ id: `id-${index}`, created_at: `2026-01-${String(index % 28 + 1).padStart(2, '0')}` }));
  assert.deepEqual(profileCursor(books), { before: books[47].created_at, beforeId: 'id-47' });
  assert.equal(profileCursor(books.slice(0, 10)), null);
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
  const page = read('app/u/[username]/page.js'), app = read('components/bookshelf-app.js'), social = read('components/preview-social.js');
  assert.ok(page.includes("client.rpc('reader_profile', { handle })"));
  assert.ok(page.includes("robots: { index: false, follow: false }"));
  assert.ok(read('app/api/profile/image/route.js').includes("asset.public ? 'public, max-age=3600, s-maxage=86400' : 'private, max-age=3600'"));
  assert.ok(app.includes("supabase.from('profiles').update({ bio: next.bio, favorite_book_ids: next.favorites, profile_public: next.isPublic })"));
  assert.ok(app.includes("if (open !== 'profile' && open !== 'profile-page') return;"));
  assert.ok(social.includes('className="social-person-link" href={profilePath(user.username)}'));
  for (const language of ['en', 'tr', 'de']) {
    const t = createTranslator(language);
    for (const key of ['profilePage', 'profileBio', 'profileFavorites', 'profilePublic', 'profilePublicHint', 'profileFriendsOnlyHint', 'profileNotFound', 'profileLibraryPrivate', 'profileLimited', 'profileAddFriend', 'viewProfile', 'copyLink', 'profilePageUnavailable', 'profileBooksLoadFailed']) assert.notEqual(t(key), key, `${language} ${key}`);
  }
});
