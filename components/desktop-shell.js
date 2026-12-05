'use client';
import Link from 'next/link';
import { ArrowRight, ArrowLeft, Bell, BookOpen, BookMarked, Compass, House, Plus, Settings, User, Users } from 'lucide-react';
import { socialBadgeText } from '@/components/preview-social';

// Computers (wider than 800px): one sidebar on the left (the D1 layout) with the brand, the
// library search, the five places, your shelves with their counts, your friends, Add a book and
// Settings. Phones keep their own top bar and bottom bar; CSS hides whichever doesn't belong.
// places: { current, onHome, onDiscover, onFriends, onInbox, youHref, onYou, inboxCount }
// shelves: [{ id, label, count, active, onChoose }]
export function DeskSidebar({ search, places, shelves, friends = [], renderAvatar, profileHref, onAdd, onSettings, t }) {
  const place = (id, Icon, label, onClick, extra = null) => (
    <button type="button" className={places.current === id ? 'desk-nav-item is-current' : 'desk-nav-item'} aria-current={places.current === id ? 'page' : undefined} onClick={onClick} data-tour={`desk-${id}`}>
      <Icon size={18} aria-hidden="true" /><span>{label}</span>{extra}
    </button>
  );
  const shelfIcon = { all: BookOpen, unread: BookMarked, lent: ArrowRight, borrowed: ArrowLeft };
  return (
    <aside className="desk-sidebar" aria-label={t('mobileNavigation')}>
      <Link href="/" className="desk-brand" onClick={places.onHome}><span className="app-logo"><img src="/liquid-bookshelf-icon.png" alt="" /></span><span>Liquid Bookshelf</span></Link>
      <div className="desk-sidebar-search">{search}</div>
      <nav className="desk-nav">
        {place('home', House, t('navHome'), places.onHome)}
        {place('discover', Compass, t('navDiscover'), places.onDiscover)}
        {places.onFriends && place('friends', Users, t('socialFriends'), places.onFriends)}
        {places.onInbox && place('inbox', Bell, t('socialInbox'), places.onInbox, places.inboxCount > 0 ? <span className="desk-nav-count" aria-label={t(places.inboxCount === 1 ? 'socialNotificationsOne' : 'socialNotifications', { count: places.inboxCount })}>{socialBadgeText(places.inboxCount)}</span> : null)}
        {places.youHref
          ? <Link href={places.youHref} className={places.current === 'you' ? 'desk-nav-item is-current' : 'desk-nav-item'} data-tour="profile"><User size={18} aria-hidden="true" /><span>{t('navYou')}</span></Link>
          : place('you', User, t('navYou'), places.onYou)}
      </nav>
      <div className="desk-sidebar-scroll">
        <p className="desk-sidebar-label">{t('deskShelves')}</p>
        <nav className="desk-nav">
          {shelves.map((shelf) => {
            const Icon = shelfIcon[shelf.id] || BookOpen;
            return <button key={shelf.id} type="button" className={shelf.active ? 'desk-nav-item is-current' : 'desk-nav-item'} aria-pressed={shelf.active} onClick={shelf.onChoose}><Icon size={18} aria-hidden="true" /><span>{shelf.label}</span><small>{shelf.count}</small></button>;
          })}
        </nav>
        {friends.length > 0 && <>
          <p className="desk-sidebar-label">{t('socialFriends')}</p>
          <nav className="desk-nav">
            {friends.slice(0, 8).map((friend) => {
              const href = profileHref(friend);
              const body = <>{renderAvatar(friend)}<span>{friend.username}</span></>;
              return href ? <Link key={friend.id} href={href} className="desk-nav-item desk-friend">{body}</Link> : <span key={friend.id} className="desk-nav-item desk-friend">{body}</span>;
            })}
          </nav>
        </>}
      </div>
      <div className="desk-sidebar-end">
        <button type="button" className="desk-add-button" onClick={onAdd} data-tour="add-book"><Plus size={18} aria-hidden="true" /><span>{t('addBook')}</span></button>
        <button type="button" className="desk-settings-button" onClick={onSettings} aria-label={t('settingsTitle')} title={t('settingsTitle')}><Settings size={18} aria-hidden="true" /></button>
      </div>
    </aside>
  );
}
