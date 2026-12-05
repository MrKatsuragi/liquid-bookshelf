'use client';
import { Settings } from 'lucide-react';
import { requestShellWindow } from '@/components/mobile-tab-bar';

// Older versions saved the profile page's language in this cookie; the page still honours it.
export const PROFILE_LANGUAGE_COOKIE = 'liquid-bookshelf-language';

// Your own profile: a gear that opens Settings over the page (the app is around it), or the
// library's Settings when it isn't.
export function ProfileSettingsButton({ label, className = 'icon-button soft profile-settings-button' }) {
  return (
    <a href="/?open=settings" className={className} aria-label={label} title={label}
      onClick={(event) => { if (requestShellWindow('settings')) event.preventDefault(); }}>
      <Settings size={20} />
    </a>
  );
}
