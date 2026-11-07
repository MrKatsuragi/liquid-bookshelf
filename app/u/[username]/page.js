import Link from 'next/link';
import { headers } from 'next/headers';
import { ArrowLeft, Lock, Pencil } from 'lucide-react';
import { socialSession } from '@/lib/server/social-session';
import { createTranslator } from '@/lib/i18n';
import { isProfileHandle, profileCursor, profileImageUrl, profileLanguage, profilePath } from '@/lib/profile/view';
import { buildDefaultAvatarSvg, defaultAvatarOptions } from '@/lib/ui/default-avatars';
import { AddFriendButton, CopyProfileLink, ProfileFavorites, ProfileLibrary } from '@/components/reader-profile';

// One reader's page: who they are, their favourites and (when they allow it) their library.
// reader_profile decides what this viewer may see; a profile that isn't theirs to see
// looks the same as one that doesn't exist.
async function loadProfile(handle) {
  if (!isProfileHandle(handle)) return { profile: null, books: [] };
  const { client } = await socialSession();
  if (!client) return { profile: null, books: [] };
  const result = await client.rpc('reader_profile', { handle });
  const profile = result.error ? null : result.data;
  if (!profile?.libraryVisible) return { profile, books: [] };
  const books = await client.rpc('reader_profile_books', { handle });
  return { profile, books: books.error || !Array.isArray(books.data) ? [] : books.data };
}

function decodeHandle(value) {
  try { return decodeURIComponent(value); } catch { return ''; }
}

export async function generateMetadata({ params }) {
  const { username } = await params;
  const handle = decodeHandle(username);
  return { title: `${isProfileHandle(handle) ? handle : 'Reader'} · Liquid Bookshelf`, robots: { index: false, follow: false } };
}

function ProfileAvatar({ profile }) {
  const src = profile.avatarRevision ? profileImageUrl({ owner: profile.userId, kind: 'avatar', version: profile.avatarRevision }) : '';
  if (src) return <span className="avatar large profile-avatar"><img src={src} alt="" /></span>;
  const preset = defaultAvatarOptions.find((avatar) => avatar.id === profile.avatarId);
  if (preset) return <span className="avatar large default-avatar profile-avatar" dangerouslySetInnerHTML={{ __html: buildDefaultAvatarSvg(preset, true) }} />;
  return <span className="avatar large fallback profile-avatar">{profile.username?.[0]?.toUpperCase() || 'R'}</span>;
}

export default async function ReaderProfilePage({ params }) {
  const { username } = await params;
  const handle = decodeHandle(username);
  const language = profileLanguage((await headers()).get('accept-language'));
  const t = createTranslator(language);
  const { profile, books } = await loadProfile(handle);
  const back = <Link href="/" className="profile-back"><ArrowLeft size={16} />{t(profile?.signedIn ? 'profileBackToLibrary' : 'profileHome')}</Link>;

  if (!profile) return (
    <main className="reader-profile-page">
      <nav className="profile-nav">{back}</nav>
      <section className="profile-card profile-missing"><Lock size={30} /><h1>{t('profileNotFound')}</h1><p>{t('profileNotFoundBody')}</p></section>
    </main>
  );

  const self = profile.relation === 'self', full = profile.access !== 'limited', path = profilePath(profile.username);
  const since = profile.memberSince ? new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(new Date(profile.memberSince)) : '';
  const relationChip = { friend: 'profileFriendChip', sent: 'profileRequestSent', received: 'profileRequestReceived' }[profile.relation];
  return (
    <main className="reader-profile-page">
      <nav className="profile-nav">{back}</nav>
      <header className="profile-card profile-hero">
        <ProfileAvatar profile={profile} />
        <div className="profile-hero-text">
          <h1>{profile.username}</h1>
          {full && profile.bio && <p className="profile-bio">{profile.bio}</p>}
          {self && full && !profile.bio && !profile.favorites?.length && <p className="profile-bio muted">{t('profileNoBio')}</p>}
          {since && <p className="profile-since">{t('profileReaderSince', { date: since })}</p>}
          {full && profile.stats && (
            <dl className="profile-stats">
              <div><dt>{t('profileBooks')}</dt><dd>{profile.stats.books}</dd></div>
              <div><dt>{t('profileRead')}</dt><dd>{profile.stats.read}</dd></div>
              <div><dt>{t('profileFriends')}</dt><dd>{profile.stats.friends}</dd></div>
            </dl>
          )}
        </div>
        <div className="profile-hero-actions">
          {self && <Link href="/?open=profile-page" className="soft-button"><Pencil size={16} />{t('profileEdit')}</Link>}
          {self && profile.public && path && <CopyProfileLink path={path} language={language} />}
          {!self && relationChip && <span className="profile-chip">{t(relationChip)}</span>}
          {!self && profile.signedIn && profile.relation === 'none' && <AddFriendButton userId={profile.userId} language={language} />}
          {!profile.signedIn && <Link href="/" className="primary-button">{t('profileSignIn')}</Link>}
        </div>
      </header>

      {!full && <section className="profile-card profile-private"><Lock size={22} /><p>{t('profileLimited', { name: profile.username })}</p></section>}

      {full && profile.favorites?.length > 0 && (
        <section className="profile-section">
          <h2>{t('profileFavorites')}</h2>
          <ProfileFavorites books={profile.favorites} owner={profile.userId} />
        </section>
      )}

      {full && (
        <section className="profile-section">
          <h2>{t('profileLibrary')}</h2>
          {profile.libraryVisible
            ? <ProfileLibrary handle={profile.username} owner={profile.userId} initialBooks={books} initialNext={profileCursor(books)} language={language} />
            : <p className="profile-empty"><Lock size={16} />{t('profileLibraryPrivate', { name: profile.username })}</p>}
        </section>
      )}
    </main>
  );
}
