'use client';

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Inbox, Search, Send, Users, X } from 'lucide-react';
import { createSocialDemo, demoBooks, demoUsers, socialDemoAllowed, socialDemoReducer } from '@/lib/social/preview';

export function usePreviewSocial({ enabled, userId, books }) {
  const [state, dispatch] = useReducer(socialDemoReducer, userId, createSocialDemo);
  useEffect(() => { dispatch({ type: 'reset', ownerId: userId }); }, [userId]);
  useEffect(() => {
    if (!state.notice || state.panel) return;
    const timer = window.setTimeout(() => dispatch({ type: 'clear-notice', ownerId: userId }), 4500);
    return () => window.clearTimeout(timer);
  }, [state.notice, state.panel, userId]);
  const active = socialDemoAllowed(enabled, typeof window === 'undefined' ? '' : window.location.hostname) && state.ownerId === userId && Boolean(userId);
  const suggested = useMemo(() => active ? state.suggested : [], [active, state.suggested]);
  return {
    active, state, suggested, count: active ? state.inbox.length : 0,
    act: action => { if (active) dispatch({ ...action, ownerId: userId, books, createdAt: new Date().toISOString() }); },
    open: panel => { if (active) dispatch({ type: 'open', ownerId: userId, panel }); },
    close: () => dispatch({ type: 'close', ownerId: userId }),
  };
}

export function SocialMenuEntries({ count, onOpen }) {
  return <div className="account-menu-section social-menu-entries">
    <span className="menu-section-label">Reading together · Preview</span>
    <button type="button" role="menuitem" className="account-menu-row" onClick={() => onOpen('friends')}><span><Users size={16} /> Friends</span></button>
    <button type="button" role="menuitem" className="account-menu-row" onClick={() => onOpen('inbox')}><span><Inbox size={16} /> Inbox</span>{count > 0 && <span className="social-count" aria-label={`${count} pending recommendations`}>{count}</span>}</button>
  </div>;
}

export function PreviewSocialPanel({ social, books, renderAvatar, renderCover }) {
  const [query, setQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState(social.state.panel.book || null);
  const [selectedFriend, setSelectedFriend] = useState(social.state.panel.friendId || '');
  const [shareStep, setShareStep] = useState(social.state.panel.book ? 2 : 1);
  const dialog = useRef(null);
  const close = useRef(social.close);
  close.current = social.close;
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector('button')?.focus();
    function keyboard(event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close.current(); }
      if (event.key !== 'Tab') return;
      const controls = [...dialog.current.querySelectorAll('button:not(:disabled),input,[tabindex="0"]')].filter(element => element.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', keyboard, true);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keyboard, true); if (previous?.isConnected) previous.focus(); };
  }, []);
  const { state, act } = social;
  const panel = state.panel;
  const friend = demoUsers.find(user => user.id === panel.friendId);
  const friends = demoUsers.filter(user => state.friends.includes(user.id));
  const title = panel.kind === 'friends' ? 'Friends' : panel.kind === 'inbox' ? 'Your reading inbox' : panel.kind === 'library' ? `${friend.username}’s library` : 'Share a little inspiration';
  const identity = user => <span className="social-person">{renderAvatar(user)}<strong>{user.username}</strong></span>;
  const friendRow = user => <article className="social-friend" key={user.id}>
    {identity(user)}<div className="social-row-actions">
      <button type="button" className="soft-button" onClick={() => social.open({ kind: 'library', friendId: user.id })}><BookOpen size={15} /> View Library</button>
      <button type="button" className="soft-button" onClick={() => social.open({ kind: 'pick-book', friendId: user.id })}><Send size={15} /> Share Book</button>
    </div>
  </article>;
  const searchResults = demoUsers.filter(user => user.username.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="modal-backdrop social-backdrop" onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) social.close(); }} onPointerDown={event => event.stopPropagation()}>
    <section ref={dialog} className="social-panel glass" role="dialog" aria-modal="true" aria-labelledby="social-panel-title">
      <header className="social-heading"><div><span className="community-eyebrow">THE READING ROOM</span><h2 id="social-panel-title">{title}</h2></div><button type="button" className="icon-button soft" aria-label="Close social panel" onClick={social.close}><X size={19} /></button></header>
      <p className="social-demo-note">Preview reading room · fictional readers, just for this session.</p>
      {!['friends', 'inbox', 'share'].includes(panel.kind) && <button type="button" className="social-back soft-button" onClick={() => social.open({ kind: 'friends' })}><ArrowLeft size={15} /> Friends</button>}
      {panel.kind === 'friends' && <>
        <label className="social-search"><span>Search users</span><span><Search size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by username..." autoComplete="off" /></span></label>
        {query.trim() ? <section className="social-section"><h3>Matching readers</h3>{searchResults.length ? searchResults.map(user => state.friends.includes(user.id) ? friendRow(user) : <article className="social-friend" key={user.id}>{identity(user)}<button type="button" className="soft-button" disabled={state.sentRequests.includes(user.id)} onClick={() => act({ type: state.requests.includes(user.id) ? 'accept-request' : 'request', id: user.id })}>{state.requests.includes(user.id) ? 'Accept request' : state.sentRequests.includes(user.id) ? 'Request sent' : 'Add friend'}</button></article>) : <p>No demo readers match that username.</p>}</section> : <>
          <section className="social-section"><h3>Your friends <span>{friends.length}</span></h3>{friends.map(friendRow)}</section>
          <section className="social-section"><h3>Pending requests <span>{state.requests.length}</span></h3>{state.requests.map(id => <article className="social-friend" key={id}>{identity(demoUsers.find(user => user.id === id))}<div className="social-row-actions"><button type="button" className="soft-button" onClick={() => act({ type: 'accept-request', id })}><Check size={15} /> Accept</button><button type="button" className="soft-button" onClick={() => act({ type: 'ignore-request', id })}>Ignore</button></div></article>)}{!state.requests.length && <p>No pending requests.</p>}</section>
        </>}
      </>}
      {panel.kind === 'library' && <section className="social-section social-readonly-library"><p className="social-readonly-label"><BookOpen size={16} /> Read-only demo library</p><p>Browse this fictional shelf. Only its owner can edit books, tags, or reading status.</p><div className="social-library-grid">{demoBooks.map(book => <article className="social-library-book" key={book.id}><img src={book.cover_url} alt={`Illustrated demo cover for ${book.title}`} /><h3>{book.title}</h3><p>{book.author}</p><span className="badge unread">UNREAD</span></article>)}</div></section>}
      {panel.kind === 'inbox' && <section className="social-section social-inbox">
        <h3>A book made them think of you <span>{state.inbox.length}</span></h3>
        {state.inbox.map(item => <article className="social-recommendation" key={item.id} data-share-id={item.id}>
          <div>{identity(demoUsers.find(user => user.id === item.senderId))}<p className="social-recommended-label">recommended a book</p></div>
          <div className="social-book-summary"><img src={item.book.cover_url} alt="Illustrated demo cover" /><div><h3>{item.book.title}</h3><p>{item.book.author}</p><small>Accept as Unread + Suggested. No ownership implied.</small></div></div>
          <div className="social-row-actions"><button type="button" className="primary-button" onClick={() => act({ type: 'accept', id: item.id })}>Add to Library</button><button type="button" className="soft-button" onClick={() => act({ type: 'ignore', id: item.id })}>Ignore</button></div>
        </article>)}
        {!state.inbox.length && <div className="social-empty"><Inbox size={32} /><h3>You’re all caught up</h3><p>Your next reading recommendation will appear here.</p></div>}
      </section>}
      {['share', 'pick-book'].includes(panel.kind) && <section className="social-section social-share-flow">
        <ol className="social-steps" aria-label="Sharing steps">{['Book', 'Friend', 'Send'].map((label, index) => <li key={label} className={shareStep === index + 1 ? 'current' : shareStep > index + 1 ? 'complete' : ''} aria-current={shareStep === index + 1 ? 'step' : undefined}><span>{shareStep > index + 1 ? <Check size={12} /> : index + 1}</span>{label}</li>)}</ol>
        {shareStep > 1 && <button type="button" className="soft-button social-back" onClick={() => setShareStep(shareStep - 1)}><ArrowLeft size={15} /> {shareStep === 2 ? 'Choose another book' : 'Choose another friend'}</button>}
        {shareStep === 1 && <><h3>Choose a book</h3><p className="muted">A good read is even better shared.</p><div className="social-book-list">{books.map(book => <button type="button" aria-pressed={selectedBook?.id === book.id} className={'social-book-choice' + (selectedBook?.id === book.id ? ' is-selected' : '')} key={book.id} onClick={() => setSelectedBook(book)}>{renderCover(book)}<span><strong>{book.title}</strong><small>{book.author}</small><small className="social-reading-state">{book.is_read ? 'Read' : 'Unread'}{book.preview_suggested ? ' · Suggested' : ''}</small></span>{selectedBook?.id === book.id && <Check size={18} />}</button>)}</div>{!books.length && <p>Your shelf is empty. Try accepting a recommendation from Inbox first.</p>}<button type="button" className="primary-button social-continue" disabled={!selectedBook} onClick={() => setShareStep(2)}>Choose a friend <Users size={16} /></button></>}
        {shareStep >= 2 && selectedBook && <div className="social-book-summary social-selected-book">{renderCover(selectedBook)}<div><span className="community-eyebrow">YOUR RECOMMENDATION</span><h3>{selectedBook.title}</h3><p>{selectedBook.author}</p></div></div>}
        {shareStep === 2 && <><h3>Choose a friend</h3><p className="muted">Whose next favourite might this be?</p>{friends.map(user => <button type="button" aria-pressed={selectedFriend === user.id} className={'social-friend social-picker' + (selectedFriend === user.id ? ' is-selected' : '')} key={user.id} onClick={() => setSelectedFriend(user.id)}>{identity(user)}<span className="social-friend-caption">Reading together</span>{selectedFriend === user.id && <Check size={18} />}</button>)}{!friends.length && <p>Accept a demo friend request to start sharing.</p>}<button type="button" className="primary-button social-continue" disabled={!selectedFriend || !friends.some(user => user.id === selectedFriend)} onClick={() => setShareStep(3)}>Review recommendation <Send size={16} /></button></>}
        {shareStep === 3 && <div className="social-send-review"><p>A little inspiration for</p>{identity(demoUsers.find(user => user.id === selectedFriend))}<p className="muted">This Preview shows the flow. No real notification is sent.</p><button type="button" className="primary-button social-send" onClick={() => act({ type: 'share', friendId: selectedFriend, book: selectedBook })}><Send size={16} /> Send to {demoUsers.find(user => user.id === selectedFriend)?.username}</button></div>}
      </section>}
      {state.notice && <p className="social-status" role="status">{state.notice}</p>}
    </section>
  </div>;
}

export function SocialShelfEntry({ count, onOpen }) {
  return <nav className="social-shelf-entry" aria-label="Reading together"><span><Users size={16} /> Reading together</span><div><button type="button" className="soft-button" onClick={() => onOpen('friends')}><Users size={16} /> Friends</button><button type="button" className="soft-button" onClick={() => onOpen('inbox')}><Inbox size={16} /> Inbox{count > 0 && <span className="social-count">{count}</span>}</button></div></nav>;
}
