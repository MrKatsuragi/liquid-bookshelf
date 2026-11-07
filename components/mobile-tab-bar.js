'use client';
import Link from 'next/link';
import { Bell, House, Plus, Users } from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';
import { socialBadgeText } from '@/components/preview-social';

// Other parts of a page (the profile page's own account menu) ask the app to open one of its
// windows with this event; the app cancels the event when it handled it.
export const SHELL_OPEN_EVENT = 'liquid-bookshelf:open';
export function requestShellWindow(kind) {
  if (typeof window === 'undefined') return false;
  return !window.dispatchEvent(new CustomEvent(SHELL_OPEN_EVENT, { detail: { kind }, cancelable: true }));
}

// Phones: Home, Friends, a round Add Book button in the middle, Inbox and your picture.
// Shown only at phone widths (CSS); on a profile page Home goes back to the library.
export function MobileTabBar({ embedded = false, onHome, onFriends, onAdd, onInbox, onAccount, accountOpen = false, count = 0, avatar, t }) {
  const tap = (action) => () => { lightHaptic(); action(); };
  return (
    <nav className="mobile-tabbar" aria-label={t('mobileNavigation')}>
      {embedded
        ? <Link href="/" className="mobile-tab" data-tour="tab-home"><House size={22} /><span>{t('navHome')}</span></Link>
        : <button type="button" className="mobile-tab is-current" aria-current="page" data-tour="tab-home" onClick={tap(onHome)}><House size={22} /><span>{t('navHome')}</span></button>}
      {onFriends && <button type="button" className="mobile-tab" data-tour="tab-friends" onClick={tap(onFriends)}><Users size={22} /><span>{t('socialFriends')}</span></button>}
      <button type="button" className="mobile-tab mobile-tab-add" data-tour="tab-add" aria-label={t('addBook')} title={t('addBook')} onClick={tap(onAdd)}><span className="mobile-tab-add-disc"><Plus size={28} strokeWidth={2.4} /></span></button>
      {onInbox && (
        <button type="button" className="mobile-tab" data-tour="tab-inbox" aria-label={count > 0 ? t(count === 1 ? 'socialNotificationsOne' : 'socialNotifications', { count }) : t('socialInbox')} onClick={tap(onInbox)}>
          <span className="mobile-tab-icon"><Bell size={22} />{count > 0 && <span className="social-count" aria-hidden="true">{socialBadgeText(count)}</span>}</span>
          <span>{t('socialInbox')}</span>
        </button>
      )}
      <button type="button" className={accountOpen ? 'mobile-tab mobile-tab-you is-open' : 'mobile-tab mobile-tab-you'} data-tour="tab-profile" aria-haspopup="menu" aria-expanded={accountOpen} onClick={tap(onAccount)}>
        <span className="mobile-tab-avatar">{avatar}</span><span>{t('navYou')}</span>
      </button>
    </nav>
  );
}
