'use client';

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BookOpen, Check, ChevronLeft, ChevronRight, Eye, EyeOff, Inbox, ListChecks, Lock, MoreHorizontal, Plus, QrCode, Search, Send, Share2, UserMinus, Users, X } from 'lucide-react';
import { createSocialDemo, demoBooks, demoUsers, sameCanonicalBook, socialDemoAllowed, socialDemoReducer } from '@/lib/social/preview';
import { socialNoticeText } from '@/lib/social/messages';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { lightHaptic } from '@/lib/ui/haptic';
import { foldSearchText } from '@/lib/search-fold';
import { BusyLabel } from '@/components/busy-dots';
import { profilePath } from '@/lib/profile/view';
import { profileQrSvg, shareInviteLink } from '@/lib/profile/share';
import { useReorderAnimation } from '@/lib/ui/reorder-animation';
import { recordDismissDebug } from '@/lib/ui/dismiss-debug';
import { FullPage } from '@/components/full-page';

// Friends: books you lent or borrowed, as a sideways row; See all opens them all on a page.
function LentBorrowedRow({ t, books, renderCover, onOpenBook }) {
  const [all, setAll] = useState(false);
  const card = (book) => (
    <button type="button" className="social-shelf-card" key={book.id} onClick={() => onOpenBook?.(book)}>
      {renderCover(book)}
      <strong>{book.title}</strong>
      <small>{book.status === 'lent' ? `→ ${book.lent_to || t('lent')}` : `← ${t('borrowed')}`}</small>
    </button>
  );
  return (
    <section className="social-shelf-row">
      <div className="social-shelf-head">
        <h3>{t('socialLentBorrowed')}</h3>
        {books.length > 3 && <button type="button" className="social-see-all" aria-haspopup="dialog" onClick={() => setAll(true)}>{t('discoverSeeAll')}<ChevronRight size={15} aria-hidden="true" /></button>}
      </div>
      <div className="social-shelf-strip">{books.map(card)}</div>
      {all && <FullPage title={t('socialLentBorrowed')} count={books.length} backLabel={t('back')} onClose={() => setAll(false)} className="is-over-panel">
        <div className="full-page-grid">{books.map(card)}</div>
      </FullPage>}
    </section>
  );
}

export function usePreviewSocial({
  enabled,
  userId,
  books
}) {
  const [state, dispatch] = useReducer(socialDemoReducer, userId, createSocialDemo);
  useEffect(() => dispatch({
    type: 'reset',
    ownerId: userId
  }), [userId]);
  useEffect(() => {
    if (!state.notice || state.panel) return;
    const timer = window.setTimeout(() => dispatch({
      type: 'clear-notice',
      ownerId: userId
    }), 4500);
    return () => clearTimeout(timer);
  }, [state.notice, state.panel, userId]);
  const active = socialDemoAllowed(enabled, typeof window === 'undefined' ? '' : location.hostname) && state.ownerId === userId && Boolean(userId);
  return {
    active,
    state,
    suggested: active ? state.suggested : [],
    count: active ? state.inbox.length + state.requests.length : 0,
    act: action => active && dispatch({
      ...action,
      ownerId: userId,
      books,
      createdAt: new Date().toISOString()
    }),
    root: panel => active && dispatch({
      type: 'root',
      ownerId: userId,
      panel
    }),
    open: panel => active && dispatch({
      type: 'open',
      ownerId: userId,
      panel
    }),
    back: () => dispatch({
      type: 'back',
      ownerId: userId
    }),
    close: () => dispatch({
      type: 'close',
      ownerId: userId
    })
  };
}

// Main-page buttons give a light haptic tap as they open Friends, Inbox or the phone hub.

// Inbox is a bell; a red badge in its corner counts what waits (9+ past nine).

export function socialBadgeText(count) {
  return count > 9 ? '9+' : String(count);
}

export function SocialToolbar({
  count,
  onOpen: openPanel,
  t
}) {
  const onOpen = kind => {
    lightHaptic();
    openPanel(kind);
  };
  return <div className="social-toolbar" aria-label={t('socialToolbar')}>
    <button type="button" className="soft-button social-toolbar-friends" data-tour="social-friends" title={t('socialFriends')} onClick={() => onOpen('friends')}>
      <Users size={17} />
      <span>{t('socialFriends')}</span>
    </button>
    <button type="button" className="soft-button social-toolbar-inbox" data-tour="social-inbox" aria-label={count > 0 ? t(count === 1 ? 'socialNotificationsOne' : 'socialNotifications', {
      count
    }) : t('socialInbox')} title={t('socialInbox')} onClick={() => onOpen('inbox')}>
      <Bell size={19} />
      {count > 0 && <span className="social-count" aria-hidden="true">{socialBadgeText(count)}</span>}
    </button>
    <button type="button" className="soft-button social-toolbar-compact" data-tour="social-hub" aria-label={t('socialHub')} title={t('socialHub')} onClick={() => onOpen('hub')}>
      <Users size={17} />
      {count > 0 && <span className="social-count" aria-hidden="true">{socialBadgeText(count)}</span>}
    </button>
  </div>;
}

function asBooks(panel) {
  return panel.books?.length ? panel.books : panel.book ? [panel.book] : [];
}
// While a menu's tour runs over an empty Friends list or Inbox, an example row (that can't be
// pressed) stands in, so the tour has something to point at.
const EXAMPLE_READER = 'tour-example-reader';

export function PreviewSocialPanel({
  social,
  books,
  renderAvatar,
  renderCover,
  dismissGuard,
  tourExample = null,
  onOpenBook,
  profileHref = '',
  t
}) {
  const [query, setQuery] = useState('');
  const [selectedBooks, setSelectedBooks] = useState([]);
  const [selectedFriend, setSelectedFriend] = useState('');
  const [shareStage, setShareStage] = useState('book');
  const [shareMessage, setShareMessage] = useState('');
  const [choosingInbox, setChoosingInbox] = useState('');
  // Computers: the Inbox is a mail-style list; this is the request or share shown beside it.
  const [inboxPick, setInboxPick] = useState('');
  // Share a book: find a book by title or author instead of scrolling the whole library.
  const [shareQuery, setShareQuery] = useState('');
  // Computers keep Sent requests open in the Inbox's list pane; phones fold it into one row.
  const [wideInbox, setWideInbox] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 801px)');
    const update = () => setWideInbox(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [friendOrder, setFriendOrder] = useState('recent');
  const [inboxChoices, setInboxChoices] = useState([]);
  const [friendMenu, setFriendMenu] = useState('');
  const [pending, setPending] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const searchRef = useRef(null);
  // Escape closes the friend sheet or the QR code before the page itself.
  const overlayClose = useRef(null);
  overlayClose.current = friendMenu ? () => setFriendMenu('') : qr ? () => setQr('') : null;
  const hold = useRef(null);
  const dialog = useRef(null);
  const heading = useRef(null);
  const previousFocus = useRef(null);
  const scrollPositions = useRef(new Map());
  const navigation = useRef(() => {});
  const nestedRef = useRef(false);
  const closeRef = useRef(() => {});
  const messageRef = useRef(null);
  const {
    state,
    act
  } = social;
  const panel = state.panel;
  const users = social.live ? state.users : demoUsers;
  const exampleReader = {
    id: EXAMPLE_READER,
    username: t('tourExampleReader'),
    avatarId: ''
  };
  const person = id => id === EXAMPLE_READER ? exampleReader : users.find(user => user.id === id) || {
    id,
    username: t('readerFallback'),
    avatarId: ''
  };
  const friend = person(panel.friendId);
  const byName = (a, b) => (a.username || '').localeCompare(b.username || '', undefined, {
    sensitivity: 'base'
  });
  const friends = users.filter(user => state.friends.includes(user.id)).sort((a, b) => friendOrder === 'recent' ? (state.lastActivity?.[b.id] || '').localeCompare(state.lastActivity?.[a.id] || '') || byName(a, b) : byName(a, b));
  const libraryBooks = social.live ? state.library.books : demoBooks;
  const panelBooks = asBooks(panel);
  const booksLocked = panelBooks.length > 0;
  const isShare = ['share', 'pick-book'].includes(panel.kind);
  const shareStages = ['book', 'friend', 'message'];
  const shareStageIndex = Math.max(0, shareStages.indexOf(shareStage));
  const panelKey = `${panel.kind}:${panel.friendId || ''}:${panelBooks.map(book => book.id).join(',')}`;
  const nested = state.panelStack.length > 0;
  nestedRef.current = nested;
  const rememberScroll = () => scrollPositions.current.set(panelKey, dialog.current?.scrollTop || 0);
  const openPanel = next => {
    rememberScroll();
    social.open(next);
  };
  function navigateOnce(event, action) {
    recordDismissDebug('social-dismiss-request', {
      kind: panel.kind,
      depth: state.panelStack.length,
      shareStage,
      inFlight: dismissGuard.isDismissing()
    });
    if (dismissGuard.request(event, action)) recordDismissDebug('social-dismiss-dispatched');
  }
  function closePanel(event) {
    navigateOnce(event, social.close);
  }
  function goBack(event) {
    navigateOnce(event, () => {
      rememberScroll();
      social.back();
    });
  }
  // A step can be opened once everything before it is filled in.
  const stageReachable = stage => stage === 'book' || (selectedBooks.length > 0 && (stage === 'friend' || Boolean(selectedFriend)));
  navigation.current = goBack;
  closeRef.current = closePanel;
  useEffect(() => {
    if (!isShare) return;
    setSelectedBooks(panelBooks);
    setSelectedFriend(panel.friendId || '');
    setShareMessage('');
    setShareStage(booksLocked ? 'friend' : 'book');
  }, [panelKey]);
  useEffect(() => {
    recordDismissDebug('social-mount');
    previousFocus.current = document.activeElement;
    const unlock = lockBodyScroll();
    const key = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (overlayClose.current) return overlayClose.current();
        nestedRef.current ? navigation.current(event) : closeRef.current(event);
        return;
      }
      if (event.key !== 'Tab' || !dialog.current) return;
      const focusable = [...dialog.current.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(node => !node.closest('[aria-hidden="true"]'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', key, true);
    return () => {
      recordDismissDebug('social-cleanup', {
        focusConnected: Boolean(previousFocus.current?.isConnected)
      });
      unlock();
      document.removeEventListener('keydown', key, true);
      previousFocus.current?.isConnected && previousFocus.current.focus();
      recordDismissDebug('social-focus-restored');
    };
  }, []);
  useLayoutEffect(() => {
    recordDismissDebug('social-layout-commit', {
      kind: panel.kind,
      depth: state.panelStack.length,
      shareStage
    });
    dialog.current?.scrollTo({
      top: scrollPositions.current.get(panelKey) || 0
    });
    requestAnimationFrame(() => {
      recordDismissDebug('social-focus-frame');
      const target = nested ? dialog.current?.querySelector('.social-heading-back') : heading.current;
      target?.focus();
    });
  }, [panelKey, shareStage, nested]);
  // Inbox actions (accept or ignore a request or books): the pressed button shows busy dots until
  // the server answers, and the other buttons wait, so a tap is never in doubt.
  const run = async (key, action) => {
    if (pending) return;
    setPending(key);
    try {
      await act(action);
    } finally {
      setPending('');
    }
  };
  const busyLabel = (key, icon, label) => <BusyLabel busy={pending === key} label={label}>
    {icon}
    {label}
  </BusyLabel>;
  // Switching Recent / A–Z moves each friend to its new place.
  const friendsListRef = useRef(null);
  useReorderAnimation(friendsListRef, friendOrder);
  const friendsExample = tourExample === 'friends' && !friends.length;
  const inboxExample = tourExample === 'inbox' && !state.inbox.length;
  const shownRequests = tourExample === 'inbox' && !state.requests.length ? [EXAMPLE_READER] : state.requests;
  const shownInbox = inboxExample ? [{
    id: 'tour-example-share',
    example: true,
    senderId: EXAMPLE_READER,
    message: t('tourExampleNote'),
    books: [{
      id: 'tour-example-book',
      title: 'Matilda',
      author: 'Roald Dahl',
      cover_url: '/demo-books/matilda.svg'
    }]
  }] : state.inbox;
  const inboxKeys = [...shownRequests.map(id => `req:${id}`), ...shownInbox.map(item => item.id)];
  const inboxSelected = inboxKeys.includes(inboxPick) ? inboxPick : inboxKeys[0] || '';
  const identity = user => <span className="social-person">
    {renderAvatar(user)}
    <strong>{user?.username}</strong>
  </span>;
  const profileLink = user => social.live && user?.id !== EXAMPLE_READER && profilePath(user?.username) ? <Link className="social-person-link" href={profilePath(user.username)} title={t('viewProfile')}>{identity(user)}</Link> : identity(user);
  const toggleBook = book => setSelectedBooks(current => current.some(item => item.id === book.id) ? current.filter(item => item.id !== book.id) : [...current, book]);
  // Friends page: a round picture per friend; tapping opens their profile. Holding it (or a
  // right-click, or its ⋯ that shows on focus/hover) opens the friend sheet: who sees your
  // library, View Library, Share books and Unfriend.
  const holdEnd = () => clearTimeout(hold.current?.timer);
  const holdProps = id => ({
    onPointerDown: event => {
      holdEnd();
      hold.current = {
        x: event.clientX,
        y: event.clientY,
        fired: false,
        timer: setTimeout(() => {
          hold.current.fired = true;
          lightHaptic();
          setFriendMenu(id);
        }, 500)
      };
    },
    // Scrolling the row is not a hold.
    onPointerMove: event => hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > 8 && holdEnd(),
    onPointerUp: holdEnd,
    onPointerCancel: holdEnd,
    onPointerLeave: holdEnd,
    onContextMenu: event => {
      event.preventDefault();
      setFriendMenu(id);
    },
    // The release that ends a hold doesn't also open the profile.
    onClickCapture: event => {
      if (!hold.current?.fired) return;
      hold.current.fired = false;
      event.preventDefault();
      event.stopPropagation();
    }
  });
  const friendAvatar = user => {
    const example = user.id === EXAMPLE_READER;
    const href = social.live && !example ? profilePath(user.username) : '';
    const face = <>
      {renderAvatar(user)}
      <small>{user.username}</small>
    </>;
    return <div className="social-avatar-item" key={user.id} data-flip-id={user.id} {...example ? {
      inert: true
    } : holdProps(user.id)}>
      {href ? <Link className="social-avatar-link" href={href} title={t('viewProfile')}>{face}</Link> : <button type="button" className="social-avatar-link" onClick={() => openPanel({
        kind: 'library',
        friendId: user.id
      })}>{face}</button>}
      {!example && <button type="button" className="social-avatar-options" aria-label={t('socialFriendOptions', {
        name: user.username
      })} onClick={() => setFriendMenu(user.id)}><MoreHorizontal size={14} /></button>}
    </div>;
  };
  // Without a profile link (Preview demo, no username yet) Invite and QR fall back to the username search.
  const focusSearch = () => searchRef.current?.focus();
  // Invite: the phone's share sheet with an invite link (opening it makes you friends).
  async function shareProfile() {
    if (!social.live && !profileHref) return focusSearch();
    if ((await shareInviteLink(profileHref, t('socialInviteMessage'))) !== 'copied') return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }
  async function showQr() {
    if (!profileHref) return focusSearch();
    setQr(await profileQrSvg(profileHref, t('profileQrLabel')));
  }
  // Books you lent to or borrowed from someone (only a lent book stores a name).
  const lentBorrowed = panel.kind === 'friends' ? books.filter(book => book.status === 'lent' || book.status === 'borrowed') : [];
  useEffect(() => {
    if (social.live) social.search(panel.kind === 'friends' ? query : '');
  }, [social.live, social.search, query, panel.kind]);
  const results = social.live ? state.searchResults : demoUsers.filter(user => user.username.toLowerCase().includes(query.trim().toLowerCase()));
  const title = panel.kind === 'friends' ? t('socialFriends') : panel.kind === 'inbox' ? t('socialInbox') : panel.kind === 'library' ? t('socialLibraryTitle', {
    name: friend?.username
  }) : panel.kind === 'hub' ? t('socialHub') : t('socialShareTitle');
  return <div className="modal-backdrop social-backdrop" onWheel={event => event.target === event.currentTarget && event.preventDefault()} onTouchMove={event => event.target === event.currentTarget && event.preventDefault()} onClick={event => {
    if (event.target !== event.currentTarget) return;
    nested ? goBack(event) : closePanel(event);
  }}><section ref={dialog} className={'social-panel glass' + (panel.kind === 'friends' ? ' is-friends' : panel.kind === 'inbox' ? ' is-inbox' : isShare ? ' is-share' : '')} role="dialog" aria-modal="true" aria-labelledby="social-panel-title"><div className="social-content-grid" aria-busy={state.busy || state.loading}>
        <header className="social-heading">
          {nested && <button type="button" className="icon-button soft social-heading-back" aria-label={t('back')} onClick={goBack}><ChevronLeft size={20} /></button>}
          <div className="social-heading-identity">
            {panel.kind === 'library' && friend && renderAvatar(friend)}
            <div><h2 ref={heading} tabIndex="-1" id="social-panel-title">{title}</h2></div>
          </div>
          {panel.kind === 'friends' && <button type="button" className="icon-button soft social-heading-qr" aria-label={t('socialShowQr')} title={t('socialShowQr')} onClick={showQr}><QrCode size={19} /></button>}
          <button type="button" className="icon-button soft social-heading-close" aria-label={t('socialClose')} onClick={closePanel}><X size={19} /></button>
        </header>
        {!social.live && <p className="social-demo-note">{t('socialDemoNote')}</p>}
        {social.live && state.loading && <p className="social-status" role="status">{t('socialOpening')}</p>}
        {panel.kind === 'hub' && <div className="social-hub">
          <button className="social-hub-card" data-tour="hub-friends" onClick={() => social.open({
            kind: 'friends'
          })}>
            <Users />
            <strong>{t('socialFriends')}</strong>
            <span>{t('socialHubFriends')}</span>
          </button>
          <button className="social-hub-card" data-tour="hub-inbox" onClick={() => social.open({
            kind: 'inbox'
          })}>
            <Bell />
            <strong>
              {t('socialInbox')}
              {social.count > 0 && <span className="social-count">{socialBadgeText(social.count)}</span>}
            </strong>
            <span>{t(social.count === 1 ? 'socialNotificationsOne' : 'socialNotifications', {
                count: social.count
              })}</span>
          </button>
          <button className="social-hub-card" onClick={() => social.open({
            kind: 'share'
          })}>
            <Send />
            <strong>{t('socialShareBooks')}</strong>
            <span>{t('socialFlow')}</span>
          </button>
        </div>}
        {panel.kind === 'friends' && <>
          <label className="social-search" data-tour="friends-search">
            <span className="search-filter">
              <Search size={18} />
              <input ref={searchRef} value={query} onChange={event => setQuery(event.target.value)} placeholder={t('socialSearchFriends')} aria-label={t('socialAddUsername')} />
            </span>
          </label>
          {query.trim() ? <section className="social-section">
            <h3>{t('socialMatching')}</h3>
            {social.live && <p className="social-status">{state.searchLoading ? t('socialLooking') : query.trim().length < 3 ? t('socialThreeChars') : !results.length ? t('socialNoMatches') : ''}</p>}
            {results.map(user => <article className="social-friend" key={user.id}>
              {profileLink(user)}
              {state.friends.includes(user.id) ? <span className="friend-badge">{t('socialFriend')}</span> : <button type="button" className="soft-button" onClick={() => act({
                type: state.requests.includes(user.id) ? 'accept-request' : state.sentRequests.includes(user.id) ? 'cancel-request' : 'request',
                id: user.id
              })}>{t(state.requests.includes(user.id) ? 'socialAcceptRequest' : state.sentRequests.includes(user.id) ? 'socialCancelRequest' : 'socialAddFriend')}</button>}
            </article>)}
          </section> : <>
            {/* Friend requests (sent and received) live in the Inbox, not here. */}
            <section className="social-section social-friend-avatars" data-tour="friends-list">
              <h3>
                {t('socialYourFriends')}
                <span>
                  {friends.length}
                  {social.live && state.friendsNext ? t('socialLoaded') : ''}
                </span>
                {friends.length > 1 && <span className="social-sort" role="group" aria-label={t('socialSortFriends')}>{['recent', 'name'].map(order => <button type="button" key={order} aria-pressed={friendOrder === order} onClick={() => setFriendOrder(order)}>{t(order === 'recent' ? 'socialSortRecent' : 'socialSortName')}</button>)}</span>}
              </h3>
              <div ref={friendsListRef} className="social-avatar-row">
                {(friendsExample ? [exampleReader] : friends).map(friendAvatar)}
                {social.live && state.friendsNext && <button type="button" className="social-avatar-item social-avatar-link" disabled={state.friendsLoading || state.busy} onClick={social.loadFriends}>
                  <span className="social-avatar-add"><MoreHorizontal size={22} /></span>
                  <small>{t('socialMoreReaders')}</small>
                </button>}
                <button type="button" className="social-avatar-item social-avatar-link" onClick={shareProfile}>
                  <span className="social-avatar-add"><Plus size={24} /></span>
                  <small>{t('socialInvite')}</small>
                </button>
              </div>
            </section>
            {lentBorrowed.length > 0 && <LentBorrowedRow t={t} books={lentBorrowed} renderCover={renderCover} onOpenBook={onOpenBook} />}
            <section className="social-invite-card">
              <QrCode size={22} aria-hidden="true" />
              <div>
                <strong>{t('socialInviteTitle')}</strong>
                <small>{t('socialInviteBody')}</small>
              </div>
              <button type="button" className="soft-button" onClick={shareProfile}>{copied ? <Check size={16} /> : <Share2 size={16} />}{t(copied ? 'linkCopied' : 'socialShare')}</button>
            </section>
          </>}
        </>}
        {panel.kind === 'library' && <section className="social-section social-readonly-library">
          <p className="social-readonly-label">
            <Lock size={16} />
            {social.live ? t('socialReadOnly', {
              count: libraryBooks.length
            }) : t('socialDemoReadOnly')}
          </p>
          {(social.live ? !state.library.error : true) ? <>
            <p>{t(social.live ? 'socialBrowse' : 'socialDemoBrowse')}</p>
            {social.live && state.library.loading && <p className="social-status">{t('socialOpeningShelf')}</p>}
            <div className="social-library-grid">{libraryBooks.map(book => <article className="social-library-book" key={book.id}>
                {social.live ? renderCover(book) : <img src={book.cover_url} alt={t('socialDemoCover')} />}
                <h3>{book.title}</h3>
                <p>{book.author}</p>
                <span className={`badge ${book.is_read ? 'read' : 'unread'}`}>{t(book.is_read ? 'read' : 'unread')}</span>
              </article>)}</div>
            {social.live && state.library.next && <button type="button" className="soft-button" disabled={state.library.loading} onClick={social.loadLibrary}>{t('socialMoreBooks')}</button>}
          </> : <div className="social-private">
            <Lock size={32} />
            <h3>{social.live ? state.library.error : t('socialPrivateShelf')}</h3>
          </div>}
        </section>}
        {/* The Inbox in two panes: on computers a Mail-style list (with Sent requests under it) and
            the chosen item beside it; on phones both panes are see-through (display: contents) and
            every item shows in full, as before. */}
        {panel.kind === 'inbox' && <div className="inbox-mail">
        <div className="inbox-pane-list">
        {/* Computers: newest-first list of requests and shares; the chosen one opens on the right.
            Phones hide this list and show every item in full. */}
        {panel.kind === 'inbox' && <nav className="inbox-list" aria-label={t('socialInbox')}>
          {/* Computers: says the empty list is the Inbox and not a broken page. */}
          {!inboxKeys.length && <p className="inbox-list-empty"><strong>{t('socialCaughtUp')}</strong><span>{t('inboxListEmpty')}</span></p>}
          {shownRequests.map(id => {
            const key = `req:${id}`;
            const sender = person(id);
            return <button type="button" key={key} className={inboxSelected === key ? 'inbox-row is-selected' : 'inbox-row'} aria-current={inboxSelected === key || undefined} onClick={() => setInboxPick(key)}>
              {renderAvatar(sender)}
              <span className="inbox-row-text"><strong>{sender?.username}</strong><span>{t('socialWantsFriends')}</span></span>
            </button>;
          })}
          {shownInbox.map(item => {
            const bundle = item.books || [item.book];
            const sender = person(item.senderId);
            return <button type="button" key={item.id} className={inboxSelected === item.id ? 'inbox-row is-selected' : 'inbox-row'} aria-current={inboxSelected === item.id || undefined} onClick={() => setInboxPick(item.id)}>
              {renderAvatar(sender)}
              <span className="inbox-row-text"><strong>{sender?.username}</strong><span>{bundle.length === 1 ? bundle[0]?.title : t('socialRecommendedMany', { count: bundle.length })}</span>{item.message && <small>“{item.message}”</small>}</span>
            </button>;
          })}
        </nav>}
        {panel.kind === 'inbox' && social.live && state.sentRequests.length > 0 && <details className="social-section social-requests social-sent-requests" open={wideInbox || undefined}>
          <summary>
            <Send size={16} aria-hidden="true" />
            <span>{t('socialSentRequests')}</span>
            <span className="social-sent-count">{state.sentRequests.length}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </summary>
          {state.sentRequests.map(id => <article className="social-friend" key={id}>
            {profileLink(person(id))}
            <div className="social-row-actions">
              <button type="button" className="soft-button" disabled={Boolean(pending)} onClick={() => run(`cancel-request:${id}`, {
                type: 'cancel-request',
                id
              })}>{busyLabel(`cancel-request:${id}`, <X size={16} />, t('cancel'))}</button>
            </div>
          </article>)}
        </details>}
        </div>
        <div className="inbox-pane-detail">
        {panel.kind === 'inbox' && shownRequests.length > 0 && <section className="social-section social-requests" data-tour="inbox-requests">
          <h3>
            {t('socialIncoming')}
            <span>{shownRequests.length}</span>
          </h3>
          {shownRequests.map(id => <article className={inboxSelected === `req:${id}` ? 'social-friend is-selected' : 'social-friend'} key={id} inert={id === EXAMPLE_READER || undefined}>
            {profileLink(person(id))}
            <span className="social-request-text">{t('socialWantsFriends')}</span>
            <div className="social-row-actions">
              <button className="soft-button social-accept" disabled={Boolean(pending)} onClick={() => run(`accept-request:${id}`, {
                type: 'accept-request',
                id
              })}>{busyLabel(`accept-request:${id}`, <Check size={16} />, t('socialAccept'))}</button>
              <button className="soft-button social-ignore" disabled={Boolean(pending)} onClick={() => run(`ignore-request:${id}`, {
                type: 'ignore-request',
                id
              })}>{busyLabel(`ignore-request:${id}`, <X size={16} />, t('socialIgnore'))}</button>
            </div>
          </article>)}
        </section>}
        {panel.kind === 'inbox' && <section data-tour="inbox-feed" className={'social-section social-inbox' + (!shownInbox.length && !shownRequests.length ? ' is-empty' : '')}>
          {shownInbox.length > 0 && <h3>
            {t('socialThoughtOfYou')}
            <span>{social.live && !inboxExample ? state.inboxTotal : shownInbox.length}</span>
          </h3>}
          {shownInbox.map(item => {
            const bundle = item.books || [item.book];
            const choiceOpen = choosingInbox === item.id;
            const sender = person(item.senderId);
            return <article className={inboxSelected === item.id ? 'social-recommendation is-selected' : 'social-recommendation'} key={item.id} data-share-id={item.id} inert={item.example || undefined}>
              <div className="social-recommendation-header">
                {social.live && !item.example && profilePath(sender?.username) ? <a className="social-person-link" href={profilePath(sender.username)} title={t('viewProfile')}>{renderAvatar(sender)}</a> : renderAvatar(sender)}
                <div>
                  {social.live && !item.example && profilePath(sender?.username) ? <a className="social-person-link" href={profilePath(sender.username)}><strong>{sender?.username}</strong></a> : <strong>{sender?.username}</strong>}
                  <p className="social-recommended-label">{t(bundle.length === 1 ? 'socialRecommendedOne' : 'socialRecommendedMany', {
                      count: bundle.length
                    })}</p>
                </div>
              </div>
              {item.message && <blockquote className="social-share-message">“{item.message}”</blockquote>}
              <div className={`social-inbox-books ${bundle.length >= 5 ? 'is-list' : 'is-grid'}`}>{bundle.map(book => {
                  const duplicate = [...books, ...state.suggested].some(existing => sameCanonicalBook(existing, book));
                  const checked = inboxChoices.includes(book.id);
                  return <div className="social-book-summary" key={book.id}>
                    {choiceOpen && <button type="button" className="social-choice-check" aria-pressed={checked} disabled={duplicate} onClick={() => setInboxChoices(current => current.includes(book.id) ? current.filter(id => id !== book.id) : [...current, book.id])}>{checked ? <Check /> : null}</button>}
                    {social.live ? renderCover(book) : <img src={book.cover_url} alt={t('socialDemoCover')} />}
                    <div>
                      <h3>{book.title}</h3>
                      <p>{book.author}</p>
                      <small>{t(duplicate ? 'socialDuplicate' : 'socialSuggestedState')}</small>
                    </div>
                  </div>;
                })}</div>
              <div className="social-row-actions" data-tour="inbox-actions">{choiceOpen ? <>
                  <button className="soft-button social-accept" disabled={!inboxChoices.length || Boolean(pending)} onClick={async () => {
                    await run(`accept-books:${item.id}`, {
                      type: 'accept-books',
                      id: item.id,
                      bookIds: inboxChoices
                    });
                    setChoosingInbox('');
                    setInboxChoices([]);
                  }}>{busyLabel(`accept-books:${item.id}`, <Check size={16} />, t('socialAddSelected', {
                      count: inboxChoices.length
                    }))}</button>
                  <button className="soft-button" onClick={() => {
                    setChoosingInbox('');
                    setInboxChoices([]);
                  }}>
                    <X size={16} />
                    {t('cancel')}
                  </button>
                </> : <>
                  <button className="soft-button social-accept" disabled={Boolean(pending)} onClick={() => run(`accept:${item.id}`, {
                    type: 'accept',
                    id: item.id
                  })}>{busyLabel(`accept:${item.id}`, <Check size={16} />, t('socialAddAll'))}</button>
                  {bundle.length > 1 && <button className="soft-button" onClick={() => {
                    setChoosingInbox(item.id);
                    setInboxChoices(bundle.filter(book => ![...books, ...state.suggested].some(existing => sameCanonicalBook(existing, book))).map(book => book.id));
                  }}>
                    <ListChecks size={16} />
                    {t('socialChooseBooks')}
                  </button>}
                  <button className="soft-button social-ignore" disabled={Boolean(pending)} onClick={() => run(`ignore:${item.id}`, {
                    type: 'ignore',
                    id: item.id
                  })}>{busyLabel(`ignore:${item.id}`, <X size={16} />, t('socialIgnore'))}</button>
                </>}</div>
            </article>;
          })}
          {social.live && state.inboxNext && <button type="button" className="soft-button" disabled={state.inboxLoading || state.busy} onClick={social.loadInbox}>{t('socialMoreRecommendations')}</button>}
          {!shownInbox.length && !state.inboxLoading && (!social.live || !state.inboxNext) && <div className="social-empty">
            <Inbox size={32} />
            <h3>{t('socialCaughtUp')}</h3>
            {/* Something to do while nothing is waiting: share a book, or invite someone. */}
            <div className="inbox-empty-actions">
              <button type="button" className="inbox-action" onClick={() => social.open({ kind: 'share' })}><Send size={20} aria-hidden="true" /><strong>{t('socialShareBooks')}</strong><span>{t('socialShareTitle')}</span></button>
              <button type="button" className="inbox-action" onClick={shareProfile}><QrCode size={20} aria-hidden="true" /><strong>{t('socialInviteTitle')}</strong><span>{t('socialInviteBody')}</span></button>
            </div>
          </div>}
        </section>}
        </div>
        </div>}
        {isShare && <section className="social-section social-share-flow">
          <ol className="social-steps">{['book', 'friend', 'message'].map((stage, index) => {
              const current = shareStage === stage;
              const complete = shareStages.indexOf(stage) < shareStageIndex;
              return <li key={stage} className={current ? 'current' : complete ? 'complete' : ''}>
                <button type="button" className="social-step-dot" aria-current={current ? 'step' : undefined} aria-label={t(stage === 'message' ? 'socialSend' : stage === 'book' ? 'socialBooks' : 'socialFriend')} disabled={current || !stageReachable(stage)} onClick={() => setShareStage(stage)}>{complete ? <Check size={12} /> : index + 1}</button>
                {t(stage === 'message' ? 'socialSend' : stage === 'book' ? 'socialBooks' : 'socialFriend')}
              </li>;
            })}</ol>
          <div className="social-share-content">
            {shareStage === 'book' && <>
              <h3>{t('socialChooseBooks')}</h3>
              <p className="social-selected-count">{t(selectedBooks.length === 1 ? 'socialSelectedOne' : 'socialSelectedCount', {
                  count: selectedBooks.length
                })}</p>
              <label className="social-share-search"><Search size={18} aria-hidden="true" /><input type="search" value={shareQuery} onChange={event => setShareQuery(event.target.value)} placeholder={t('deskSearchLibrary')} aria-label={t('deskSearchLibrary')} enterKeyHint="search" autoComplete="off" />{shareQuery && <button type="button" className="search-clear" aria-label={t('clearSearch')} onClick={() => setShareQuery('')}><X size={16} /></button>}</label>
              <div className="social-book-list">{books.filter(book => !shareQuery.trim() || foldSearchText(`${book.title} ${book.author || ''}`).includes(foldSearchText(shareQuery.trim()))).map(book => {
                  const selected = selectedBooks.some(item => item.id === book.id);
                  return <button type="button" aria-pressed={selected} className={'social-book-choice' + (selected ? ' is-selected' : '')} key={book.id} onClick={() => toggleBook(book)}>
                    {renderCover(book)}
                    <span>
                      <strong>{book.title}</strong>
                      <small>{book.author}</small>
                    </span>
                    {selected && <span className="social-selected-check"><Check /></span>}
                  </button>;
                })}</div>
            </>}
            {shareStage === 'friend' && <>
              <h3>{t('socialChooseFriend')}</h3>
              {friends.map(user => <button type="button" aria-pressed={selectedFriend === user.id} className={'social-friend social-picker' + (selectedFriend === user.id ? ' is-selected' : '')} key={user.id} onClick={() => setSelectedFriend(user.id)}>
                {identity(user)}
                {selectedFriend === user.id && <Check />}
              </button>)}
              {social.live && state.friendsNext && <button type="button" className="soft-button" disabled={state.friendsLoading || state.busy} onClick={social.loadFriends}>{t('socialMoreReaders')}</button>}
            </>}
            {shareStage === 'message' && <div className="social-send-review">
              <h3>{t('socialReviewSend')}</h3>
              {identity(person(selectedFriend))}
              <div className="social-review-books">{selectedBooks.map(book => <div className="social-book-summary" key={book.id}>
                  {renderCover(book)}
                  <div>
                    <h3>{book.title}</h3>
                    <p>{book.author}</p>
                  </div>
                </div>)}</div>
              {booksLocked && <button type="button" className="soft-button social-add-more" onClick={() => setShareStage('book')}>{t('socialAddMore')}</button>}
              <label className="social-message-field">
                <span>{t('socialPersonalNote')}</span>
                <textarea ref={messageRef} rows="2" maxLength="400" value={shareMessage} placeholder={t('socialMessagePlaceholder')} onChange={event => {
                  setShareMessage(event.target.value);
                  event.target.style.height = 'auto';
                  event.target.style.height = `${Math.min(event.target.scrollHeight, 144)}px`;
                }} />
              </label>
            </div>}
          </div>
          <footer className="social-share-footer">
            <div>
              <span>{t('socialSelected')}</span>
              <strong>{shareStage === 'book' ? t(selectedBooks.length === 1 ? 'socialBookOne' : 'socialBookCount', {
                  count: selectedBooks.length
                }) : shareStage === 'friend' ? (selectedFriend ? person(selectedFriend)?.username : t('socialChooseFriend')) : `${t(selectedBooks.length === 1 ? 'socialBookOne' : 'socialBookCount', {
                  count: selectedBooks.length
                })} · ${person(selectedFriend)?.username}`}</strong>
            </div>
            <div className="social-share-footer-actions">
              {shareStageIndex > 0 && <button type="button" className="soft-button social-previous" onClick={() => setShareStage(shareStages[shareStageIndex - 1])}>
                <ChevronLeft size={17} />
                {t('previous')}
              </button>}
              {shareStage !== 'message' ? <button type="button" className="primary-button" disabled={shareStage === 'book' ? !selectedBooks.length : !selectedFriend} onClick={() => setShareStage(shareStages[shareStageIndex + 1])}>{t('continue')}</button> : <button type="button" className="primary-button" disabled={state.busy || !selectedBooks.length || !selectedFriend} onClick={() => act({
                type: 'share',
                friendId: selectedFriend,
                sharedBooks: selectedBooks,
                message: shareMessage.trim()
              })}><BusyLabel busy={state.busy} label={t(selectedBooks.length === 1 ? 'socialSendOne' : 'socialSendCount', {
                  count: selectedBooks.length
                })}><Send size={16} /> {t(selectedBooks.length === 1 ? 'socialSendOne' : 'socialSendCount', {
                    count: selectedBooks.length
                  })}</BusyLabel></button>}
            </div>
          </footer>
        </section>}
        {state.notice && <p className="social-status" role="status">{socialNoticeText(state, t)}</p>}
        {friendMenu && (() => {
          const user = person(friendMenu);
          const shared = Boolean(state.libraryShares?.[user.id]);
          const close = () => setFriendMenu('');
          return <div className="social-confirm-backdrop social-sheet-backdrop" onClick={event => event.target === event.currentTarget && close()}><section className="social-friend-sheet" role="dialog" aria-modal="true" aria-label={t('socialFriendOptions', {
              name: user.username
            })} data-tour="friends-actions">
              <header>
                {renderAvatar(user)}
                <strong>{user.username}</strong>
              </header>
              <div className="social-sheet-group">
                <button type="button" autoFocus className="social-library-toggle" data-tour="friends-visibility" role="switch" aria-checked={shared} disabled={social.live && (state.loading || state.busy)} onClick={() => act({
                  type: 'privacy',
                  id: user.id,
                  value: !shared
                })}>
                  {shared ? <Eye size={16} /> : <EyeOff size={16} />}
                  <span>{t('socialShareLibraryWith', {
                      name: user.username
                    })}</span>
                  <small>{t(shared ? 'socialLibraryShared' : 'socialLibraryHidden')}</small>
                </button>
                {/* View Library opens the friend's page (the in-window library is the fallback without real profiles). */}
                {social.live && profilePath(user.username) ? <Link className="social-view-library" href={profilePath(user.username)} onClick={close}>
                  <BookOpen size={16} />
                  <span>{t('socialViewLibrary')}</span>
                </Link> : <button type="button" onClick={() => {
                  close();
                  openPanel({
                    kind: 'library',
                    friendId: user.id
                  });
                }}>
                  <BookOpen size={16} />
                  <span>{t('socialViewLibrary')}</span>
                </button>}
                <button type="button" onClick={() => {
                  close();
                  openPanel({
                    kind: 'pick-book',
                    friendId: user.id
                  });
                }}>
                  <Send size={16} />
                  <span>{t('socialShareBooks')}</span>
                </button>
                <button type="button" className="danger" onClick={() => {
                  close();
                  act({
                    type: 'confirm-remove',
                    id: user.id
                  });
                }}>
                  <UserMinus size={16} />
                  <span>{t('socialUnfriend')}</span>
                </button>
              </div>
              <button type="button" className="social-sheet-cancel" onClick={close}>{t('cancel')}</button>
            </section></div>;
        })()}
        {qr && <div className="social-confirm-backdrop social-sheet-backdrop" onClick={event => event.target === event.currentTarget && setQr('')}><section className="social-confirm-dialog social-qr-dialog" role="dialog" aria-modal="true" aria-label={t('profileShowQr')}>
            <div className="profile-qr-code" dangerouslySetInnerHTML={{
            __html: qr
          }} />
            <p>{profileHref}</p>
            <div>
              <button type="button" className="primary-button" onClick={shareProfile}>{copied ? <Check size={16} /> : <Share2 size={16} />}{t(copied ? 'linkCopied' : 'profileShareLinkItem')}</button>
              <button type="button" className="soft-button" autoFocus onClick={() => setQr('')}>{t('close')}</button>
            </div>
          </section></div>}
        {state.confirmRemove && (() => {
          const user = person(state.confirmRemove);
          return <div className="social-confirm-backdrop"><section className="social-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="remove-friend-title">
              <h3 id="remove-friend-title">{t('socialRemoveTitle', {
                  name: user?.username
                })}</h3>
              <p>{t('socialRemoveBody', {
                  name: user?.username
                })}</p>
              <div>
                <button type="button" className="danger-button" onClick={() => act({
                  type: 'remove-friend',
                  id: user.id
                })}>{t('socialRemoveFriend')}</button>
                <button type="button" className="soft-button" onClick={() => act({
                  type: 'cancel-remove'
                })}>{t('cancel')}</button>
              </div>
            </section></div>;
        })()}
      </div></section></div>;
}
