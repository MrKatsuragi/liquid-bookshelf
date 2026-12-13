'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownAZ, Check, ChevronLeft, ChevronRight, Ellipsis, Pencil, QrCode, Search, Send, Share, Share2, UserMinus, UserPlus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FAVORITES_CHANGED_EVENT, FRIENDSHIP_CHANGED_EVENT, requestShellWindow } from '@/components/mobile-tab-bar';
import { createTranslator } from '@/lib/i18n';
import { profileCoverSrc } from '@/lib/profile/view';
import { clothColor } from '@/lib/ui/cloth-color';
import { BusyLabel } from '@/components/busy-dots';
import { useReorderAnimation } from '@/lib/ui/reorder-animation';
import Dropdown from '@/components/dropdown';
import { FullPage } from '@/components/full-page';
import { StripArrows } from '@/components/strip-arrows';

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

// The banner's Search button (a friend's page) opens the library's search box.
const PROFILE_SEARCH_EVENT = 'liquid-bookshelf:profile-search';

// A cover with its title and author under it; read books get a green tick on the cover. Tapping
// it opens the book's page in the app: your own copy on your profile, or (someone else's) the
// same preview Discover shows, with Add to library. Signed out, there is no app to open it in.
function ProfileBook({ book, owner, self = false, t }) {
  const open = () => {
    if (self) requestShellWindow('book', { bookId: book.id });
    else requestShellWindow('external-book', { book: { title: book.title || '', author: book.author || '', cover_url: profileCoverSrc(book, owner), publication_year: book.publication_year ? String(book.publication_year) : '', language: book.language || '', isbn: book.isbn || '', publisher: book.publisher || '' } });
  };
  return (
    <li className="profile-book" data-flip-id={book.id}>
      <button type="button" className="profile-book-open" onClick={open} aria-label={book.author ? `${book.title}, ${book.author}` : book.title}>
        <span className="profile-book-cover">
          <ProfileCover book={book} owner={owner} />
          {book.is_read && <span className="profile-read-tick" role="img" aria-label={t('read')}><Check size={14} strokeWidth={3} /></span>}
        </span>
        <strong>{book.title}</strong>
        {book.author && <span>{book.author}</span>}
      </button>
    </li>
  );
}

// The library: read-state chips, a search box and a sort, then the cover grid. Each change
// asks the server for the first page; more pages load on request, never by polling.
export function ProfileLibrary({ handle, owner, initialBooks, initialNext, language, self = false }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const [filters, setFilters] = useState({ read: 'all', q: '', sort: 'recent' });
  const [typed, setTyped] = useState('');
  const [books, setBooks] = useState(initialBooks);
  const [next, setNext] = useState(initialNext);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef(null);
  const sequence = useRef(0);
  const first = useRef(true);
  // A new order or filter result shuffles the covers into place.
  const grid = useRef(null);
  useReorderAnimation(grid, books.map((book) => book.id).join(','));

  async function load(offset, nextFilters, append) {
    const request = ++sequence.current;
    setLoading(true); setFailed(false);
    try {
      const query = new URLSearchParams({ u: handle, read: nextFilters.read, q: nextFilters.q, sort: nextFilters.sort, offset: String(offset) });
      const response = await fetch(`/api/profile/books?${query}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('load failed');
      const page = await response.json();
      if (request !== sequence.current) return;
      setBooks((current) => append ? [...current, ...page.books.filter((book) => !current.some((item) => item.id === book.id))] : page.books);
      setNext(page.next);
    } catch {
      if (request === sequence.current) setFailed(true);
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((current) => current.q === typed.trim() ? current : { ...current, q: typed.trim() }), 300);
    return () => window.clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    const open = () => {
      setSearchOpen(true);
      window.requestAnimationFrame(() => { searchInput.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); searchInput.current?.focus({ preventScroll: true }); });
    };
    window.addEventListener(PROFILE_SEARCH_EVENT, open);
    return () => window.removeEventListener(PROFILE_SEARCH_EVENT, open);
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    load(0, filters, false);
  }, [filters]);

  const filtered = filters.read !== 'all' || filters.q;
  return (
    <>
      <div className="profile-library-bar">
        {/* Only filters the profile route can answer; Lent, Reading and "You don't have" have no data there yet. */}
        <div className="profile-chips" role="group" aria-label={t('profileReadFilter')}>
          {['all', 'unread', 'read'].map((value) => <button type="button" key={value} aria-pressed={filters.read === value} onClick={() => setFilters((current) => ({ ...current, read: value }))}>{t(value === 'all' ? 'profileAllBooks' : value)}</button>)}
        </div>
        {/* Phones show the box after the banner's Search; computers always show it. */}
        <label className={`profile-library-search search-filter${searchOpen || typed ? ' is-open' : ''}`}><Search size={18} /><input ref={searchInput} value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={t('profileSearchBooks')} aria-label={t('profileSearchBooks')} />{typed && <button type="button" className="search-clear" aria-label={t('clearSearch')} onClick={() => setTyped('')}><X size={16} /></button>}</label>
        <Dropdown className="profile-library-sort" value={filters.sort} label={t('profileSortLabel')} leadingIcon={<ArrowDownAZ size={16} />} onChange={(value) => setFilters((current) => ({ ...current, sort: value }))}
          options={[['recent', 'profileSortRecent'], ['title', 'profileSortTitle'], ['author', 'profileSortAuthor']].map(([value, key]) => ({ value, label: t(key) }))} />
      </div>
      <div className="profile-library-results" aria-busy={loading}>
        {books.length ? <ul ref={grid} className="profile-book-grid">{books.map((book) => <ProfileBook key={book.id} book={book} owner={owner} self={self} t={t} />)}</ul>
          : !loading && <p className="profile-empty">{t(filtered ? 'profileNoMatches' : 'profileEmptyLibrary')}</p>}
      </div>
      {failed && <p className="profile-empty" role="status">{t('profileBooksLoadFailed')}</p>}
      {next !== null && books.length > 0 && <button type="button" className="soft-button profile-more" onClick={() => load(next, filters, true)} disabled={loading}><BusyLabel busy={loading} label={t('profileMoreBooks')}>{t('profileMoreBooks')}</BusyLabel></button>}
    </>
  );
}

// A shelf row (favourites): covers that slide sideways, and See all to open them all as a grid
// on a page of their own. Built for long lists (up to 64): the covers load lazily.
export function ProfileShelfRow({ title, books, owner, language, self = false }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const [all, setAll] = useState(false);
  const strip = useRef(null);
  return (
    <section className="profile-row">
      <div className="profile-row-head">
        <h2>{title}</h2>
        {books.length > 3 && <button type="button" className="profile-see-all" aria-haspopup="dialog" onClick={() => setAll(true)}>{t('profileSeeAll')}<ChevronRight size={15} /></button>}
      </div>
      <div className="strip-wrap"><StripArrows target={strip} t={t} /><ul ref={strip} className="profile-strip">{books.map((book) => <ProfileBook key={book.id} book={book} owner={owner} self={self} t={t} />)}</ul></div>
      {all && <ProfileShelfPage title={title} books={books} owner={owner} self={self} t={t} onClose={() => setAll(false)} />}
    </section>
  );
}

function ProfileShelfPage({ title, books, owner, self, t, onClose }) {
  return (
    <FullPage title={title} count={books.length} backLabel={t('back')} onClose={onClose}>
      <ul className="profile-book-grid">{books.map((book) => <ProfileBook key={book.id} book={book} owner={owner} self={self} t={t} />)}</ul>
    </FullPage>
  );
}

// Round buttons on the banner, and the buttons under the counts.
export function ProfileBackButton({ language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const router = useRouter();
  return <button type="button" className="profile-round profile-back" aria-label={t('back')} title={t('back')} onClick={() => { if (window.history.length > 1) router.back(); else router.push('/'); }}><ChevronLeft size={22} /></button>;
}

export function ProfileSearchButton({ language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  return <button type="button" className="profile-round" aria-label={t('profileSearchBooks')} title={t('profileSearchBooks')} onClick={() => window.dispatchEvent(new Event(PROFILE_SEARCH_EVENT))}><Search size={20} /></button>;
}

export function ProfileEditButton({ language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  return <button type="button" className="soft-button profile-action" onClick={openProfileEditor}><Pencil size={16} />{t('profileEdit')}</button>;
}

export function ProfileShareBookButton({ userId, language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  return <button type="button" className="soft-button profile-action" onClick={() => requestShellWindow('pick-book', { friendId: userId })}><Send size={16} />{t('profileShareBook')}</button>;
}

// Opens Settings -> Profile & Account over the page, or the library's copy of it when the app isn't around.
function openProfileEditor() { if (!requestShellWindow('profile')) window.location.href = '/?open=profile'; }

// "⋯" beside the name: copy the link, the system share sheet, or a QR code to scan.
// A profile's ⋯ menu, in this order: Share a book (friends), Share profile link, Share QR code,
// Add friend (anyone not yet a friend, when the page lets you see them), Unfriend (friends).
// trigger: 'round' (on the banner: Share, or ⋯ with icon="more") or 'wide' (Share under the counts).
export function ProfileShareMenu({ path, isPublic, self, language, userId = '', username = '', friend = false, canAddFriend = false, signedIn = true, trigger = 'round', icon = 'share' }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState('');
  const [friendState, setFriendState] = useState('idle');
  const root = useRef(null);
  const url = () => new URL(path, window.location.origin).href;
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  // The phone's share sheet (which also offers Copy); where there is none, the link is copied.
  async function shareLink() {
    if (typeof navigator.share === 'function') {
      setOpen(false);
      try { await navigator.share({ title: document.title, url: url() }); } catch { /* Cancelled. */ }
      return;
    }
    try { await navigator.clipboard.writeText(url()); setCopied(true); window.setTimeout(() => { setCopied(false); setOpen(false); }, 1200); } catch { /* The address bar still has the link. */ }
  }
  async function showQr() {
    setOpen(false);
    const { BrowserQRCodeSvgWriter } = await import('@zxing/browser');
    const svg = new BrowserQRCodeSvgWriter().write(url(), 240, 240);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t('profileQrLabel'));
    setQr(svg.outerHTML);
  }
  function openInApp(kind, extra) {
    setOpen(false);
    requestShellWindow(kind, extra);
  }
  async function addFriend() {
    if (friendState === 'busy' || friendState === 'sent') return;
    setFriendState('busy');
    try {
      const response = await fetch('/api/social', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'request', targetId: userId }) });
      setFriendState(response.ok ? 'sent' : 'failed');
    } catch {
      setFriendState('failed');
    }
  }
  return (
    <div className="profile-share" ref={root}>
      {trigger === 'wide'
        ? <button type="button" className="soft-button profile-action" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Share size={16} />{t('profileShare')}</button>
        : <button type="button" className="profile-round" aria-label={t(icon === 'more' ? 'profileMoreActions' : 'profileShareMenu')} title={t(icon === 'more' ? 'profileMoreActions' : 'profileShareMenu')} aria-expanded={open} onClick={() => setOpen((value) => !value)}>{icon === 'more' ? <Ellipsis size={20} /> : <Share size={19} />}</button>}
      {open && (
        <div className="profile-share-menu glass" role="menu">
          {friend && <button type="button" role="menuitem" onClick={() => openInApp('pick-book', { friendId: userId })}><Send size={16} />{t('profileShareBook')}</button>}
          <button type="button" role="menuitem" onClick={shareLink}>{copied ? <Check size={16} /> : <Share2 size={16} />}{t(copied ? 'linkCopied' : 'profileShareLinkItem')}</button>
          <button type="button" role="menuitem" onClick={showQr}><QrCode size={16} />{t('profileShareQrItem')}</button>
          {canAddFriend && signedIn && <button type="button" role="menuitem" onClick={addFriend} disabled={friendState === 'busy' || friendState === 'sent'}>{friendState === 'sent' ? <Check size={16} /> : <UserPlus size={16} />}{t(friendState === 'sent' ? 'profileRequestSent' : friendState === 'failed' ? 'profileTryAgain' : 'profileAddFriend')}</button>}
          {canAddFriend && !signedIn && <a role="menuitem" className="profile-share-menu-link" href="/"><UserPlus size={16} />{t('profileAddFriendSignIn')}</a>}
          {friend && <button type="button" role="menuitem" className="danger" onClick={() => openInApp('unfriend', { userId, username })}><UserMinus size={16} />{t('profileUnfriend')}</button>}
          {self && !isPublic && <p className="profile-share-note">{t('profileShareFriendsOnly')}</p>}
        </div>
      )}
      {qr && createPortal(<ProfileQrDialog svg={qr} path={path} username={username} t={t} onClose={() => setQr('')} />, document.body)}
    </div>
  );
}

// The QR code, with a button that sends it as a picture (the phone's share sheet), or saves it
// where sharing files isn't possible.
function ProfileQrDialog({ svg, path, username, t, onClose }) {
  const [file, setFile] = useState(null);
  useEffect(() => {
    let cancelled = false;
    pngFile().then((made) => { if (!cancelled) setFile(made); }).catch(() => {});
    return () => { cancelled = true; };
    // Made once per QR code.
  }, [svg]);
  async function pngFile() {
    const image = new Image();
    const source = svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    await image.decode();
    const size = 720, margin = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(image, margin, margin, size - margin * 2, size - margin * 2);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    canvas.width = 0; canvas.height = 0;
    return new File([blob], `${(username || 'profile').replace(/[^\p{L}\p{N}_.-]/gu, '')}-liquid-bookshelf-qr.png`, { type: 'image/png' });
  }
  function shareImage() {
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: document.title }).catch(() => { /* Cancelled. */ });
      return;
    }
    // No file sharing here (most computers): save the picture instead.
    const href = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = href; link.download = file.name;
    document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return (
    <div className="modal-backdrop profile-qr-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="profile-qr glass" role="dialog" aria-modal="true" aria-label={t('profileShowQr')}>
        <button type="button" className="icon-button soft" onClick={onClose} aria-label={t('close')}><X size={18} /></button>
        <div className="profile-qr-code" dangerouslySetInnerHTML={{ __html: svg }} />
        <p>{path}</p>
        <button type="button" className="primary-button profile-qr-share" onClick={shareImage} disabled={!file}><Share2 size={16} />{t('profileShareQrImage')}</button>
      </section>
    </div>
  );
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
  if (state === 'sent') return <span className="profile-chip profile-action"><Check size={15} />{t('profileRequestSent')}</span>;
  return (
    <button type="button" className="primary-button profile-action" onClick={send} disabled={state === 'busy'}>
      <BusyLabel busy={state === 'busy'} label={t('profileAddFriend')}><UserPlus size={16} />{t(state === 'failed' ? 'profileTryAgain' : 'profileAddFriend')}</BusyLabel>
    </button>
  );
}

// Empty favourites on your own page: a nudge that opens the editor.
export function PickFavoritesPrompt({ language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  return <p className="profile-empty">{t('profileFavoritesNudge')} <button type="button" className="profile-inline-link" onClick={openProfileEditor}>{t('profilePickFavorites')}</button></p>;
}

// The bio shows three lines ending in "…"; tapping it opens the rest (and tapping again closes
// it). Short bios that fit are plain text.
export function ProfileBio({ text }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => { if (!element.classList.contains('is-open')) setLong(element.scrollHeight > element.clientHeight + 1); };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [text]);
  const toggle = () => { if (long || open) setOpen((value) => !value); };
  return (
    <p ref={ref} className={`profile-bio${open ? ' is-open' : ''}${long || open ? ' is-expandable' : ''}`}
      role={long || open ? 'button' : undefined} tabIndex={long || open ? 0 : undefined} aria-expanded={long || open ? open : undefined}
      onClick={toggle} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } }}>
      {text}
    </p>
  );
}

// After Unfriend or a starred book, this profile page asks the server for itself again (only this
// page: the library is never reloaded), so the relation, menu and favourites update.
export function ProfileRefreshWatcher() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    const events = [FRIENDSHIP_CHANGED_EVENT, FAVORITES_CHANGED_EVENT];
    events.forEach((name) => window.addEventListener(name, refresh));
    return () => events.forEach((name) => window.removeEventListener(name, refresh));
  }, [router]);
  return null;
}
