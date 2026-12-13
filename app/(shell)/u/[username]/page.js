import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { ChevronLeft, Library, Lock } from 'lucide-react';
import { socialSession } from '@/lib/server/social-session';
import { createTranslator } from '@/lib/i18n';
import { isProfileHandle, profileImageUrl, profileLanguage, profileLibraryQuery, profileNextOffset, profilePath } from '@/lib/profile/view';
import { buildDefaultAvatarSvg, defaultAvatarOptions } from '@/lib/ui/default-avatars';
import { clothColor } from '@/lib/ui/cloth-color';
import { AddFriendButton, PickFavoritesPrompt, ProfileBackButton, ProfileBio, ProfileEditButton, ProfileRefreshWatcher, ProfileLibrary, ProfileSearchButton, ProfileShareBookButton, ProfileShareMenu, ProfileShelfRow } from '@/components/reader-profile';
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

// The page's bar (computers, and phones when no profile is shown): Your library on the left,
// the logo in the middle and Settings on the right; signed out, a Sign in button instead.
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

// The reader's colour (from their name) fading into the page, or their banner picture with the same fade.
function ProfileBanner({ profile }) {
  const src = profile.bannerRevision ? profileImageUrl({ owner: profile.userId, kind: 'banner', version: profile.bannerRevision }) : '';
  return <div className={`profile-banner${src ? ' has-image' : ''}`} aria-hidden="true">{src && <img src={src} alt="" />}</div>;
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

  // One layout for every profile (yours, a friend's, anyone's): only what the buttons do differs.
  const self = profile.relation === 'self', full = profile.access !== 'limited', path = profilePath(profile.username);
  const friend = profile.relation === 'friend', canAddFriend = !self && profile.relation === 'none';
  const since = profile.memberSince ? new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(new Date(profile.memberSince)) : '';
  const relationChip = { friend: 'profileFriendChip', sent: 'profileRequestSent', received: 'profileRequestReceived' }[profile.relation];
  const stats = full && profile.stats ? [['books', 'profileBooks'], ['read', 'profileRead'], ['friends', 'profileFriends']].filter(([key]) => Number.isFinite(profile.stats[key])) : [];
  const canShare = Boolean(path) && (self || full);
  const menu = { path, isPublic: profile.public, self, language, userId: profile.userId, username: profile.username, friend, canAddFriend, signedIn: Boolean(profile.signedIn) };
  return (
    <main className="reader-profile-page">
      <ProfileTopBar viewer={viewer} t={t} />
      {(friend || self) && <ProfileRefreshWatcher />}
      <div className="profile-hero" style={{ '--banner-accent': clothColor(profile.username || '') }}>
        <ProfileBanner profile={profile} />
        <div className="profile-bar">
          {!self && <ProfileBackButton language={language} />}
          <span className="profile-bar-spacer" />
          {self && canShare && <ProfileShareMenu {...menu} />}
          {self && <ProfileSettingsButton label={t('settingsTitle')} className="profile-round profile-settings-round" />}
          {!self && profile.libraryVisible && <ProfileSearchButton language={language} />}
          {!self && canShare && <ProfileShareMenu {...menu} icon="more" />}
        </div>
      </div>
      <header className="profile-head">
        <ProfileAvatar person={profile} className="profile-head-avatar" />
        <div className="profile-head-text">
          <h1>{profile.username}</h1>
          <p className="profile-handle">@{profile.username}{!self && relationChip && <span className="profile-chip">{t(relationChip)}</span>}</p>
        </div>
      </header>
      {((full && profile.bio) || since) && (
        <div className="profile-about">
          {full && profile.bio && <ProfileBio text={profile.bio} />}
          {since && <p className="profile-since">{t('profileReaderSince', { date: since })}</p>}
        </div>
      )}
      {stats.length > 0 && <dl className="profile-stats">{stats.map(([key, label]) => <div key={key}><dt>{t(label)}</dt><dd>{profile.stats[key]}</dd></div>)}</dl>}
      <div className="profile-actions">
        {self && <ProfileEditButton language={language} />}
        {friend && <ProfileShareBookButton userId={profile.userId} language={language} />}
        {canAddFriend && profile.signedIn && <AddFriendButton userId={profile.userId} language={language} />}
        {canShare && <ProfileShareMenu {...menu} trigger="wide" />}
      </div>

      {!full && <section className="profile-card profile-private"><Lock size={22} /><p>{t('profileLimited', { name: profile.username })}</p></section>}

      {full && profile.favorites?.length > 0 && <ProfileShelfRow title={t('profileFavorites')} books={profile.favorites} owner={profile.userId} language={language} self={self} />}
      {full && !profile.favorites?.length && self && (
        <section className="profile-row">
          <div className="profile-row-head"><h2>{t('profileFavorites')}</h2></div>
          <PickFavoritesPrompt language={language} />
        </section>
      )}

      {full && (
        <section className="profile-section">
          <div className="profile-library-head"><h2>{t('profileLibrary')}</h2>{profile.libraryVisible && profile.stats && <span className="profile-library-count">{profile.stats.books} {t('profileBooks')}</span>}</div>
          {profile.libraryVisible
            ? <ProfileLibrary handle={profile.username} owner={profile.userId} initialBooks={books} initialNext={profileNextOffset(books, 0)} language={language} self={self} />
            : <p className="profile-empty"><Lock size={16} />{t('profileLibraryPrivate', { name: profile.username })}</p>}
        </section>
      )}
      {!profile.signedIn && <p className="profile-signup"><Link href="/">{t('profileSignIn')}</Link></p>}
    </main>
  );
}
