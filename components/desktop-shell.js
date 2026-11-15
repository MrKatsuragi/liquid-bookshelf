'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BookOpen, ChevronLeft, ChevronRight, House, Layers, Menu, PanelsTopLeft, Plus, Settings, Users } from 'lucide-react';
import { socialBadgeText } from '@/components/preview-social';

// Computers (wider than 800px): a page header instead of the boxed toolbar, a row of filter
// chips under it, and a side bar on the left. Phones keep their own toolbar and bottom bar; CSS
// hides whichever layout doesn't belong at the current width.

// Header: ☰ and the logo on the left, the search in the middle, then Add book, the Inbox bell
// and your picture on the right. It reports its height (with the chips) to --desk-top-height so
// the page and the sticky selection bar start under it.
export function DesktopHeader({ onToggleNav, navOpen, search, chips, onAdd, inbox, avatar, t }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const measure = () => { if (node.offsetHeight) document.documentElement.style.setProperty('--desk-top-height', `${node.offsetHeight}px`); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <header className="desk-top" ref={ref}>
      <div className="desk-header">
        <div className="desk-header-start">
          <button type="button" className="desk-icon-button" aria-label={t('navMenu')} title={t('navMenu')} aria-expanded={navOpen} onClick={onToggleNav} data-tour="filters"><Menu size={22} /></button>
          <Link href="/" className="desk-brand"><span className="app-logo"><img src="/liquid-bookshelf-icon.png" alt="" /></span><span>Liquid Bookshelf</span></Link>
        </div>
        <div className="desk-header-search">{search}</div>
        <div className="desk-header-end">
          <button type="button" className="desk-add-button" onClick={onAdd} data-tour="add-book"><Plus size={20} /><span>{t('addBook')}</span></button>
          {inbox && (
            <button type="button" className="desk-icon-button desk-inbox" data-tour="social-inbox" aria-label={inbox.count > 0 ? t(inbox.count === 1 ? 'socialNotificationsOne' : 'socialNotifications', { count: inbox.count }) : t('socialInbox')} title={t('socialInbox')} onClick={inbox.onOpen}>
              <Bell size={22} />{inbox.count > 0 && <span className="social-count" aria-hidden="true">{socialBadgeText(inbox.count)}</span>}
            </button>
          )}
          {avatar}
        </div>
      </div>
      {/* The chips row sits in the same fixed block, starting after the side bar. */}
      {chips}
    </header>
  );
}

// Chips: the sort order, Read / Unread, ownership and the view, each group in a row that
// scrolls sideways; arrows appear at an edge when there is more in that direction.
export function DesktopChips({ groups, t }) {
  const row = useRef(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const node = row.current;
    if (!node) return undefined;
    const update = () => setEdges({ start: node.scrollLeft > 4, end: node.scrollLeft + node.clientWidth < node.scrollWidth - 4 });
    update();
    node.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => { node.removeEventListener('scroll', update); observer.disconnect(); };
  }, []);
  const scroll = (direction) => row.current?.scrollBy({ left: direction * Math.max(240, row.current.clientWidth * 0.6), behavior: 'smooth' });
  return (
    <div className="desk-chips" data-tour="filters-menu">
      {edges.start && <button type="button" className="desk-chips-arrow start" aria-label={t('chipsBack')} onClick={() => scroll(-1)}><ChevronLeft size={20} /></button>}
      <div className="desk-chips-row" ref={row} role="toolbar" aria-label={t('libraryFilters')}>
        {groups.map((group) => (
          <div key={group.id} className="desk-chip-group" role="group" aria-label={group.label} data-tour={group.tour}>
            {group.options.map((option) => (
              <button key={option.value} type="button" className={option.active ? 'desk-chip active' : 'desk-chip'} aria-pressed={option.active} onClick={() => group.onChoose(option.value)}>
                {option.icon}{option.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      {edges.end && <button type="button" className="desk-chips-arrow end" aria-label={t('chipsForward')} onClick={() => scroll(1)}><ChevronRight size={20} /></button>}
    </div>
  );
}

// Side bar. Narrow: Home and Friends with their names under the icons, Settings at the bottom.
// Open (☰): Home; a Friends section headed by the Friends button, with up to five friends under it
// (Show more adds five; the middle scrolls);
// the kinds of book; Settings stays fixed at the bottom.
export function SideNav({ open, current, onHome, onFriends, friends = [], renderAvatar, profileHref, types, onSettings, t }) {
  const [shown, setShown] = useState(5);
  const kindIcon = { book: BookOpen, comics: PanelsTopLeft, manga: Layers };
  const friendsButton = <button type="button" className={current === 'friends' ? 'side-nav-item is-current' : 'side-nav-item'} onClick={onFriends} data-tour="social-friends"><Users size={22} /><span>{t('socialFriends')}</span></button>;
  return (
    <nav className={open ? 'side-nav is-open' : 'side-nav'} aria-label={t('mobileNavigation')}>
      <div className="side-nav-scroll">
        <button type="button" className={current === 'home' ? 'side-nav-item is-current' : 'side-nav-item'} onClick={onHome}><House size={22} /><span>{t('navHome')}</span></button>
        {onFriends && !open && friendsButton}
        {onFriends && open && (
          // Open: the Friends button heads its own section, with your friends right under it.
          <div className="side-nav-section side-nav-friends">
            {friendsButton}
            {friends.slice(0, shown).map((friend) => {
              const href = profileHref(friend);
              const body = <>{renderAvatar(friend)}<span>{friend.username}</span></>;
              return href
                ? <Link key={friend.id} href={href} className="side-nav-friend">{body}</Link>
                : <span key={friend.id} className="side-nav-friend">{body}</span>;
            })}
            {friends.length > shown && <button type="button" className="side-nav-more" onClick={() => setShown((count) => count + 5)}>{t('navShowMore')}</button>}
          </div>
        )}
        {open && (
          <div className="side-nav-section">
            <p className="side-nav-heading">{t('filterGroupType')}</p>
            {types.options.map((option) => {
              const Icon = kindIcon[option.value] || BookOpen;
              return <button key={option.value} type="button" className={option.active ? 'side-nav-item is-current' : 'side-nav-item'} aria-pressed={option.active} onClick={() => types.onChoose(option.value)}><Icon size={20} /><span>{option.label}</span></button>;
            })}
          </div>
        )}
      </div>
      <button type="button" className="side-nav-item side-nav-settings" onClick={onSettings}><Settings size={22} /><span>{t('settingsTitle')}</span></button>
    </nav>
  );
}
