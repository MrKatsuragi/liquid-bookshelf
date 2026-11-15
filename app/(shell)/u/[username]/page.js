import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { ChevronLeft, Library, Lock } from 'lucide-react';
import { socialSession } from '@/lib/server/social-session';
import { createTranslator } from '@/lib/i18n';
import { isProfileHandle, profileImageUrl, profileLanguage, profileLibraryQuery, profileNextOffset, profilePath } from '@/lib/profile/view';
import { buildDefaultAvatarSvg, defaultAvatarOptions } from '@/lib/ui/default-avatars';
import { AddFriendButton, PickFavoritesPrompt, ProfileBio, ProfileFriendshipWatcher, ProfileCover, ProfileFavorites, ProfileLibrary, ProfileShareMenu } from '@/components/reader-profile';
import { PROFILE_EDIT_EVENT, ProfileEditor } from '@/components/reader-profile-editor';
import { PROFILE_LANGUAGE_COOKIE, ProfileSettingsButton } from '@/components/profile-settings-button';
import { countryAppLanguage } from '@/lib/book-search/country';


// One reader's page: banner, who they are, favourites and (when they allow it) the library.
// reader_profile decides what this viewer may see; a profile that isn't theirs to see
// looks the same as one that doesn't exist.
async function loadProfile(handle) {
  const { client, user } = await socialSession();
  if (!client) return { profile: null, books: [], viewer: null };
  // The viewer's own row (their language; RLS limits it to them), the profile and its first books
  // are asked for at the same time, so opening a profile waits for one round trip, not three.
  // reader_profile_books runs the same access checks itself and returns nothing when the
  // library isn't visible to this viewer.
  const valid = isProfileHandle(handle);
  const [viewerResult, result, booksResult] = await Promise.all([
    user ? client.from('profiles').select('username,profile_avatar_id,avatar_path,app_language').eq('user_id', user.id).maybeSingle() : null,
    valid ? client.rpc('reader_profile', { handle }) : null,
    valid ? client.rpc('reader_profile_books', { handle, ...profileLibraryQuery() }) : null,
  ]);
  const viewerRow = viewerResult?.data || null;
  const viewer = viewerRow ? { userId: user.id, email: user.email, language: viewerRow.app_language, username: viewerRow.username, avatarId: viewerRow.profile_avatar_id, avatarRevision: viewerRow.avatar_path ? await revisionOf(viewerRow.avatar_path) : null } : null;
  if (!valid) return { profile: null, books: [], viewer };
  const profile = result.error ? null : result.data;
  if (!profile?.libraryVisible) return { profile, books: [], viewer };
  return { profile, books: booksResult.error || !Array.isArray(booksResult.data) ? [] : booksResult.data, viewer };
}

// Same md5 the database uses for avatar revisions, so the picture is cached once.
async function revisionOf(text) {
  const { createHash } = await import('node:crypto');
  return createHash('md5').update(text).digest('hex');
}

function decodeHandle(value) {
  try { return decodeURIComponent(value); } catch { return ''; }
}

export async function generateMetadata({ params }) {
  const { username } = await params;
  const handle = decodeHandle(username);
  return { title: `${isProfileHandle(handle) ? handle : 'Reader'} · Liquid Bookshelf`, robots: { index: false, follow: false } };
}

function ProfileAvatar({ person, className = '' }) {
  const src = person.avatarRevision ? profileImageUrl({ owner: person.userId, kind: 'avatar', version: person.avatarRevision }) : '';
  if (src) return <span className={`avatar profile-avatar ${className}`}><img src={src} alt="" /></span>;
  const preset = defaultAvatarOptions.find((avatar) => avatar.id === person.avatarId);
  if (preset) return <span className={`avatar default-avatar profile-avatar ${className}`} dangerouslySetInnerHTML={{ __html: buildDefaultAvatarSvg(preset, true) }} />;
  return <span className={`avatar fallback profile-avatar ${className}`}>{person.username?.[0]?.toUpperCase() || 'R'}</span>;
}

// The page's bar: Your library on the left, the logo in the middle (just the logo on phones)
// and Settings on the right; signed out, a Sign in button instead.
function ProfileTopBar({ viewer, t }) {
  return (
    <header className={viewer ? 'profile-topbar has-viewer' : 'profile-topbar'}>
      <div className="profile-topbar-side">
        {viewer && <Link href="/" className="soft-button profile-topbar-library"><ChevronLeft size={18} /><Library size={17} /><span>{t('profileBackToLibrary')}</span></Link>}
      </div>
      <Link href="/" className="brand-button profile-brand" aria-label="Liquid Bookshelf"><span className="app-logo"><img src="/liquid-bookshelf-icon.png" alt="" /></span><span className="profile-brand-name">Liquid Bookshelf</span></Link>
      <div className="profile-topbar-side end">
        {viewer ? <ProfileSettingsButton label={t('settingsTitle')} /> : <Link href="/" className="primary-button profile-topbar-signin">{t('signIn')}</Link>}
      </div>
    </header>
  );
}

// No banner: a soft blur of the favourite covers, or the plain reading-room gradient.
function ProfileBanner({ profile }) {
  const src = profile.bannerRevision ? profileImageUrl({ owner: profile.userId, kind: 'banner', version: profile.bannerRevision }) : '';
  if (src) return <div className="profile-banner"><img src={src} alt="" /></div>;
  const covers = (profile.favorites || []).slice(0, 4);
  return <div className={`profile-banner${covers.length ? ' collage' : ''}`} aria-hidden="true">{covers.map((book) => <ProfileCover key={book.id} book={book} owner={profile.userId} />)}</div>;
}

export default async function ReaderProfilePage({ params }) {
  const { username } = await params;
  const handle = decodeHandle(username);
  const { profile, books, viewer } = await loadProfile(handle);
  // Your app language when signed in, then the one picked on this page, then where you are
  // (Vercel's location header), then the browser's.
  const picked = (await cookies()).get(PROFILE_LANGUAGE_COOKIE)?.value;
  const requestHeaders = await headers();
  const located = requestHeaders.get('x-vercel-ip-country');
  const language = ['en', 'tr', 'de'].includes(viewer?.language) ? viewer.language : ['en', 'tr', 'de'].includes(picked) ? picked : located ? countryAppLanguage(located) : profileLanguage(requestHeaders.get('accept-language'));
  const t = createTranslator(language);

  if (!profile) return (
    <main className="reader-profile-page">
      <ProfileTopBar viewer={viewer} t={t} />
      <section className="profile-card profile-missing"><Lock size={30} /><h1>{t('profileNotFound')}</h1><p>{t('profileNotFoundBody')}</p></section>
    </main>
  );

  const self = profile.relation === 'self', full = profile.access !== 'limited', path = profilePath(profile.username);
  const since = profile.memberSince ? new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(new Date(profile.memberSince)) : '';
  const relationChip = { friend: 'profileFriendChip', sent: 'profileRequestSent', received: 'profileRequestReceived' }[profile.relation];
  const stats = full && profile.stats ? [['books', 'profileBooks'], ['thisYear', 'profileThisYear'], ['read', 'profileRead'], ['friends', 'profileFriends']].filter(([key]) => Number.isFinite(profile.stats[key])) : [];
  return (
    <main className="reader-profile-page">
      <ProfileTopBar viewer={viewer} t={t} />
      {profile.relation === 'friend' && <ProfileFriendshipWatcher />}
      <ProfileBanner profile={profile} />
      <header className="profile-head">
        <ProfileAvatar person={profile} className="profile-head-avatar" />
        {/* The name and its actions sit on the banner; the bio, date and counts sit under it. */}
        <div className="profile-name-row">
          <h1>{profile.username}</h1>
          {self && <ProfileEditor profile={profile} language={language} />}
          {!self && relationChip && <span className="profile-chip">{t(relationChip)}</span>}
          {!self && profile.signedIn && profile.relation === 'none' && <AddFriendButton userId={profile.userId} language={language} />}
          {path && (self || full) && <ProfileShareMenu path={path} isPublic={profile.public} self={self} language={language} userId={profile.userId} username={profile.username} friend={profile.relation === 'friend'} canAddFriend={!self && profile.relation === 'none'} signedIn={Boolean(profile.signedIn)} />}
        </div>
        <div className="profile-head-main">
          {full && profile.bio && <ProfileBio text={profile.bio} />}
          {since && <p className="profile-since">{t('profileReaderSince', { date: since })}</p>}
        </div>
        {stats.length > 0 && (
          <dl className="profile-stats">
            {stats.map(([key, label]) => <div key={key}><dd>{profile.stats[key]}</dd><dt>{t(label)}</dt></div>)}
          </dl>
        )}
      </header>

      {!full && <section className="profile-card profile-private"><Lock size={22} /><p>{t('profileLimited', { name: profile.username })}</p></section>}

      {full && (profile.favorites?.length > 0 || self) && (
        <section className="profile-section">
          <h2 className="profile-rule">{t('profileFavoriteBooks')}</h2>
          {profile.favorites?.length > 0
            ? <ProfileFavorites books={profile.favorites} owner={profile.userId} />
            : <PickFavoritesPrompt language={language} eventName={PROFILE_EDIT_EVENT} />}
        </section>
      )}

      {full && (
        <section className="profile-section">
          <h2 className="profile-rule">{t('profileLibrary')}{profile.libraryVisible && profile.stats && <span>{profile.stats.books}</span>}</h2>
          {profile.libraryVisible
            ? <ProfileLibrary handle={profile.username} owner={profile.userId} initialBooks={books} initialNext={profileNextOffset(books, 0)} language={language} />
            : <p className="profile-empty"><Lock size={16} />{t('profileLibraryPrivate', { name: profile.username })}</p>}
        </section>
      )}
      {!profile.signedIn && <p className="profile-signup"><Link href="/">{t('profileSignIn')}</Link></p>}
    </main>
  );
}
