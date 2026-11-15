'use client';

import Link from 'next/link';
import { Bell, House, Plus, Users } from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';
import { socialBadgeText } from '@/components/preview-social';

// Other parts of a page (the profile page's own account menu) ask the app to open one of its

// windows with this event; the app cancels the event when it handled it.

export const SHELL_OPEN_EVENT = 'liquid-bookshelf:open';

// Sent after the app ends a friendship, so an open profile page can show the new state.

export const FRIENDSHIP_CHANGED_EVENT = 'liquid-bookshelf:friendship-changed';

export function requestShellWindow(kind, extra = {}) {
  if (typeof window === 'undefined') return false;
  return !window.dispatchEvent(new CustomEvent(SHELL_OPEN_EVENT, {
    detail: {
      ...extra,
      kind
    },
    cancelable: true
  }));
}

// Phones: Home, Friends, a round Add Book button in the middle, Inbox and your picture.

// Shown only at phone widths (CSS); on a profile page Home goes back to the library.

export function MobileTabBar({
  embedded = false,
  current = null,
  onHome,
  onFriends,
  onAdd,
  onInbox,
  onAccount,
  onProfile,
  profileHref = '',
  count = 0,
  avatar,
  t
}) {
  const tap = action => () => {
    lightHaptic();
    action();
  };
  const tab = name => current === name ? 'mobile-tab is-current' : 'mobile-tab';
  return (<nav className="mobile-tabbar" aria-label={t('mobileNavigation')}>
    {embedded ? <Link href="/" className="mobile-tab" data-tour="tab-home">
      <House size={22} />
      <span>{t('navHome')}</span>
    </Link> : <button type="button" className={tab('home')} aria-current={current === 'home' ? 'page' : undefined} data-tour="tab-home" onClick={tap(onHome)}>
      <House size={22} />
      <span>{t('navHome')}</span>
    </button>}
    {onFriends && <button type="button" className={tab('friends')} data-tour="tab-friends" onClick={tap(onFriends)}>
      <Users size={22} />
      <span>{t('socialFriends')}</span>
    </button>}
    <button type="button" className="mobile-tab mobile-tab-add" aria-label={t('addBook')} title={t('addBook')} onClick={tap(onAdd)}><span className="mobile-tab-add-disc" data-tour="tab-add"><Plus size={28} strokeWidth={2.4} /></span></button>
    {onInbox && (<button type="button" className={tab('inbox')} data-tour="tab-inbox" aria-label={count > 0 ? t(count === 1 ? 'socialNotificationsOne' : 'socialNotifications', {
      count
    }) : t('socialInbox')} onClick={tap(onInbox)}>
      <span className="mobile-tab-icon">
        <Bell size={22} />
        {count > 0 && <span className="social-count" aria-hidden="true">{socialBadgeText(count)}</span>}
      </span>
      <span>{t('socialInbox')}</span>
    </button>)}
    {/* Your picture opens your profile page (account settings while you have no username yet). */}
    {profileHref ? <Link href={profileHref} className={embedded && current === 'you' ? 'mobile-tab mobile-tab-you is-current' : 'mobile-tab mobile-tab-you'} data-tour="tab-profile" onClick={event => {
      lightHaptic();
      onProfile?.(event);
    }}>
      <span className="mobile-tab-avatar">{avatar}</span>
      <span>{t('navYou')}</span>
    </Link> : <button type="button" className="mobile-tab mobile-tab-you" data-tour="tab-profile" onClick={tap(onAccount)}>
      <span className="mobile-tab-avatar">{avatar}</span>
      <span>{t('navYou')}</span>
    </button>}
  </nav>);
}
