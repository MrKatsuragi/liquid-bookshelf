'use client';
import { useMemo, useState } from 'react';
import { Check, Link2, UserPlus } from 'lucide-react';
import { createTranslator } from '@/lib/i18n';
import { profileCoverSrc } from '@/lib/profile/view';
import { clothColor } from '@/lib/ui/cloth-color';
import { BusyLabel } from '@/components/busy-dots';

// A cover on a profile page: the picture, or a cloth cover with the title when there is none.
export function ProfileCover({ book, owner }) {
  const [failed, setFailed] = useState(false);
  const src = profileCoverSrc(book, owner);
  if (src && !failed) return <span className="book-cover profile-cover"><img src={src} alt={`${book.title || 'Book'} cover`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /></span>;
  return (
    <span className="book-cover profile-cover titled" style={{ '--cloth': clothColor(book.title || '') }} role="img" aria-label={`${book.title || 'Book'} cover`}>
      <span className="titled-cover-text"><strong>{book.title}</strong>{book.author && <small>{book.author}</small>}</span>
    </span>
  );
}

function ProfileBook({ book, owner, t }) {
  return (
    <li className="profile-book">
      <ProfileCover book={book} owner={owner} />
      <strong>{book.title}</strong>
      {book.author && <span>{book.author}</span>}
      <small className={`badge ${book.is_read ? 'read' : 'unread'}`}>{t(book.is_read ? 'read' : 'unread')}</small>
    </li>
  );
}

// The library grid; more books load on request, never by polling.
export function ProfileLibrary({ handle, owner, initialBooks, initialNext, language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const [books, setBooks] = useState(initialBooks);
  const [next, setNext] = useState(initialNext);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function loadMore() {
    if (!next || loading) return;
    setLoading(true); setFailed(false);
    try {
      const query = new URLSearchParams({ u: handle, before: next.before, beforeId: next.beforeId });
      const response = await fetch(`/api/profile/books?${query}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('load failed');
      const page = await response.json();
      setBooks((current) => [...current, ...page.books.filter((book) => !current.some((item) => item.id === book.id))]);
      setNext(page.next);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  if (!books.length) return <p className="profile-empty">{t('profileEmptyLibrary')}</p>;
  return (
    <>
      <ul className="profile-book-grid">{books.map((book) => <ProfileBook key={book.id} book={book} owner={owner} t={t} />)}</ul>
      {failed && <p className="profile-empty" role="status">{t('profileBooksLoadFailed')}</p>}
      {next && <button type="button" className="soft-button profile-more" onClick={loadMore} disabled={loading}><BusyLabel busy={loading} label={t('profileMoreBooks')}>{t('profileMoreBooks')}</BusyLabel></button>}
    </>
  );
}

export function ProfileFavorites({ books, owner }) {
  return <ul className="profile-favorites">{books.map((book) => <li key={book.id}><ProfileCover book={book} owner={owner} /><span>{book.title}</span></li>)}</ul>;
}

export function CopyProfileLink({ path, language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { /* The address bar still has the link. */ }
  }
  return <button type="button" className="soft-button" onClick={copy}>{copied ? <Check size={16} /> : <Link2 size={16} />}{t(copied ? 'linkCopied' : 'copyLink')}</button>;
}

// Sends a friend request through the existing social route.
export function AddFriendButton({ userId, language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const [state, setState] = useState('idle');
  async function send() {
    if (state !== 'idle' && state !== 'failed') return;
    setState('busy');
    try {
      const response = await fetch('/api/social', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'request', targetId: userId }) });
      setState(response.ok ? 'sent' : 'failed');
    } catch {
      setState('failed');
    }
  }
  if (state === 'sent') return <span className="profile-chip"><Check size={15} />{t('profileRequestSent')}</span>;
  return (
    <button type="button" className="primary-button" onClick={send} disabled={state === 'busy'}>
      <BusyLabel busy={state === 'busy'} label={t('profileAddFriend')}><UserPlus size={16} />{t(state === 'failed' ? 'profileTryAgain' : 'profileAddFriend')}</BusyLabel>
    </button>
  );
}
