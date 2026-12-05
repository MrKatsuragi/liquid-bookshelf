'use client';

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BookOpen, Check, ChevronLeft, Eye, EyeOff, Inbox, ListChecks, Lock, MoreHorizontal, Search, Send, UserMinus, Users, X } from 'lucide-react';
import { createSocialDemo, demoBooks, demoUsers, sameCanonicalBook, socialDemoAllowed, socialDemoReducer } from '@/lib/social/preview';
import { socialNoticeText } from '@/lib/social/messages';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { lightHaptic } from '@/lib/ui/haptic';
import { BusyLabel } from '@/components/busy-dots';
import { profilePath } from '@/lib/profile/view';
import { useReorderAnimation } from '@/lib/ui/reorder-animation';
import { recordDismissDebug } from '@/lib/ui/dismiss-debug';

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
  t
}) {
  const [query, setQuery] = useState('');
  const [selectedBooks, setSelectedBooks] = useState([]);
  const [selectedFriend, setSelectedFriend] = useState('');
  const [shareStage, setShareStage] = useState('book');
  const [shareMessage, setShareMessage] = useState('');
  const [choosingInbox, setChoosingInbox] = useState('');
  const [friendOrder, setFriendOrder] = useState('recent');
  const [inboxChoices, setInboxChoices] = useState([]);
  const [friendMenu, setFriendMenu] = useState('');
  const [pending, setPending] = useState('');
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
  // A friend's ⋯ menu closes on a tap anywhere else or Escape.
  useEffect(() => {
    if (!friendMenu) return undefined;
    const close = event => {
      if (!event.target.closest?.('.social-friend-more')) setFriendMenu('');
    };
    const key = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setFriendMenu('');
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', key, true);
    };
  }, [friendMenu]);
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
  const identity = user => <span className="social-person">
    {renderAvatar(user)}
    <strong>{user?.username}</strong>
  </span>;
  const profileLink = user => social.live && user?.id !== EXAMPLE_READER && profilePath(user?.username) ? <Link className="social-person-link" href={profilePath(user.username)} title={t('viewProfile')}>{identity(user)}</Link> : identity(user);
  const toggleBook = book => setSelectedBooks(current => current.some(item => item.id === book.id) ? current.filter(item => item.id !== book.id) : [...current, book]); // A friend's card: the left part (picture and name) opens their profile; the right part keeps
  // its own controls, with room around them so they are easy to hit: who sees your library,
  // View Library, and ⋯ for Share a book and Unfriend.
  const friendLink = user => social.live && user?.id !== EXAMPLE_READER && profilePath(user?.username) ? <Link className="social-friend-main" href={profilePath(user.username)} title={t('viewProfile')}>{identity(user)}</Link> : <span className="social-friend-main">{identity(user)}</span>;
  const friendRow = user => <article className="social-friend" key={user.id} data-flip-id={user.id}>
    {friendLink(user)}
    <div className="social-row-actions" data-tour="friends-actions">
      <button type="button" className="soft-button social-library-toggle" data-tour="friends-visibility" role="switch" aria-checked={Boolean(state.libraryShares?.[user.id])} aria-label={t('socialShareLibraryWith', {
        name: user.username
      })} title={t('socialShareLibraryWith', {
        name: user.username
      })} disabled={social.live && (state.loading || state.busy)} onClick={() => act({
        type: 'privacy',
        id: user.id,
        value: !state.libraryShares?.[user.id]
      })}>
        {state.libraryShares?.[user.id] ? <Eye size={15} /> : <EyeOff size={15} />}
        {t(state.libraryShares?.[user.id] ? 'socialLibraryShared' : 'socialLibraryHidden')}
      </button>
      {/* View Library opens the friend's page, like tapping their name (the in-window library is the fallback without real profiles). */}
      {social.live && profilePath(user.username) ? <Link className="soft-button social-view-library" href={profilePath(user.username)}>
        <BookOpen size={15} />
        {t('socialViewLibrary')}
      </Link> : <button type="button" className="soft-button" onClick={() => openPanel({
        kind: 'library',
        friendId: user.id
      })}>
        <BookOpen size={15} />
        {t('socialViewLibrary')}
      </button>}
      <div className="social-friend-more">
        <button type="button" className="icon-button soft social-friend-more-button" aria-label={t('socialFriendOptions', {
          name: user.username
        })} title={t('socialFriendOptions', {
          name: user.username
        })} aria-expanded={friendMenu === user.id} onClick={() => setFriendMenu(current => current === user.id ? '' : user.id)}><MoreHorizontal size={17} /></button>
        {friendMenu === user.id && <div className="dropdown-popover social-friend-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => {
            setFriendMenu('');
            openPanel({
              kind: 'pick-book',
              friendId: user.id
            });
          }}><span className="dropdown-option-label">
              <Send size={16} />
              {t('socialShareBooks')}
            </span></button>
          <button type="button" role="menuitem" className="danger" onClick={() => {
            setFriendMenu('');
            act({
              type: 'confirm-remove',
              id: user.id
            });
          }}><span className="dropdown-option-label">
              <UserMinus size={16} />
              {t('socialUnfriend')}
            </span></button>
        </div>}
      </div>
    </div>
  </article>;
  useEffect(() => {
    if (social.live) social.search(panel.kind === 'friends' ? query : '');
  }, [social.live, social.search, query, panel.kind]);
  const results = social.live ? state.searchResults : demoUsers.filter(user => user.username.toLowerCase().includes(query.trim().toLowerCase()));
  const title = panel.kind === 'friends' ? t('socialFriends') : panel.kind === 'inbox' ? t('socialInboxTitle') : panel.kind === 'library' ? t('socialLibraryTitle', {
    name: friend?.username
  }) : panel.kind === 'hub' ? t('socialHub') : t('socialShareTitle');
  return <div className="modal-backdrop social-backdrop" onWheel={event => event.target === event.currentTarget && event.preventDefault()} onTouchMove={event => event.target === event.currentTarget && event.preventDefault()} onClick={event => {
    if (event.target !== event.currentTarget) return;
    nested ? goBack(event) : closePanel(event);
  }}><section ref={dialog} className="social-panel glass" role="dialog" aria-modal="true" aria-labelledby="social-panel-title"><div className="social-content-grid" aria-busy={state.busy || state.loading}>
        <header className="social-heading">
          {nested && <button type="button" className="icon-button soft social-heading-back" aria-label={t('back')} onClick={goBack}><ChevronLeft size={20} /></button>}
          <div className="social-heading-identity">
            {panel.kind === 'library' && friend && renderAvatar(friend)}
            <div><h2 ref={heading} tabIndex="-1" id="social-panel-title">{title}</h2></div>
          </div>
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
            <span>{t('socialAddUsername')}</span>
            <span className="search-filter">
              <Search size={18} />
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder={t('socialSearch')} />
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
            <section ref={friendsListRef} className="social-section" data-tour="friends-list">
              <h3>
                {t('socialYourFriends')}
                <span>
                  {friends.length}
                  {social.live && state.friendsNext ? t('socialLoaded') : ''}
                </span>
                {friends.length > 1 && <span className="social-sort" role="group" aria-label={t('socialSortFriends')}>{['recent', 'name'].map(order => <button type="button" key={order} aria-pressed={friendOrder === order} onClick={() => setFriendOrder(order)}>{t(order === 'recent' ? 'socialSortRecent' : 'socialSortName')}</button>)}</span>}
              </h3>
              {friendsExample ? <div className="social-tour-example" inert>{friendRow(exampleReader)}</div> : friends.map(friendRow)}
            </section>
            {social.live && state.sentRequests.length > 0 && <section className="social-section">
              <h3>
                {t('socialSentRequests')}
                <span>{state.sentRequests.length}</span>
              </h3>
              {state.sentRequests.map(id => <article className="social-friend" key={id}>
                {profileLink(person(id))}
                <button type="button" className="soft-button" onClick={() => act({
                  type: 'cancel-request',
                  id
                })}>{t('socialCancelRequest')}</button>
              </article>)}
            </section>}
            {social.live && state.friendsNext && <button type="button" className="soft-button" disabled={state.friendsLoading || state.busy} onClick={social.loadFriends}>{t('socialMoreReaders')}</button>}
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
        {panel.kind === 'inbox' && shownRequests.length > 0 && <section className="social-section social-requests" data-tour="inbox-requests">
          <h3>
            {t('socialIncoming')}
            <span>{shownRequests.length}</span>
          </h3>
          {shownRequests.map(id => <article className="social-friend" key={id} inert={id === EXAMPLE_READER || undefined}>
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
            return <article className="social-recommendation" key={item.id} data-share-id={item.id} inert={item.example || undefined}>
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
          </div>}
        </section>}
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
              <div className="social-book-list">{books.map(book => {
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
