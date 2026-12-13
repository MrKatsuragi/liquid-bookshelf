'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Compass, House, Plus, Users } from 'lucide-react';
import { lightHaptic } from '@/lib/ui/haptic';

// Other parts of a page (the profile page's own account menu) ask the app to open one of its

// windows with this event; the app cancels the event when it handled it.

export const SHELL_OPEN_EVENT = 'liquid-bookshelf:open';

// Sent after the app ends a friendship, so an open profile page can show the new state.

export const FRIENDSHIP_CHANGED_EVENT = 'liquid-bookshelf:friendship-changed';
export const FAVORITES_CHANGED_EVENT = 'liquid-bookshelf:favorites-changed';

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

// Phones: a floating glass bar with Home, Discover, Add Book, Friends and your picture. It
// shrinks while the page scrolls down and grows back on the way up. Shown only at phone widths
// (CSS); on a profile page Home goes back to the library.

export function MobileTabBar({
  embedded = false,
  current = null,
  onHome,
  onDiscover,
  onFriends,
  onAdd,
  onAccount,
  onProfile,
  profileHref = '',
  avatar,
  t
}) {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        if (Math.abs(y - last) < 8) return;
        setSmall(y > last && y > 0);
        last = y;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  const tap = action => () => {
    lightHaptic();
    action();
  };
  const tab = name => current === name ? 'mobile-tab is-current' : 'mobile-tab';
  const here = name => current === name ? 'page' : undefined;
  return (<nav className={small ? 'mobile-tabbar is-small' : 'mobile-tabbar'} aria-label={t('mobileNavigation')}>
    {embedded ? <Link href="/" className="mobile-tab" data-tour="tab-home" onClick={() => {
      lightHaptic();
      onHome();
    }}>
      <House size={22} />
      <span>{t('navHome')}</span>
    </Link> : <button type="button" className={tab('home')} aria-current={here('home')} data-tour="tab-home" onClick={tap(onHome)}>
      <House size={22} />
      <span>{t('navHome')}</span>
    </button>}
    <button type="button" className={tab('discover')} aria-current={here('discover')} data-tour="tab-discover" onClick={tap(onDiscover)}>
      <Compass size={22} />
      <span>{t('navDiscover')}</span>
    </button>
    <button type="button" className="mobile-tab" aria-label={t('addBook')} data-tour="tab-add" onClick={tap(onAdd)}>
      <Plus size={22} />
      <span>{t('navAdd')}</span>
    </button>
    {onFriends && <button type="button" className={tab('friends')} aria-current={here('friends')} data-tour="tab-friends" onClick={tap(onFriends)}>
      <Users size={22} />
      <span>{t('socialFriends')}</span>
    </button>}
    {/* Your picture opens your profile page (account settings while you have no username yet). */}
    {profileHref ? <Link href={profileHref} className={embedded && current === 'you' ? 'mobile-tab mobile-tab-you is-current' : 'mobile-tab mobile-tab-you'} aria-current={embedded ? here('you') : undefined} data-tour="tab-profile" onClick={event => {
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
