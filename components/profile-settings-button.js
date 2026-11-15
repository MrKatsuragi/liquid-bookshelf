'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, FileText, Globe2, Library, LockKeyhole, LogOut, Palette, Settings, UserRound } from 'lucide-react';
import { appLanguages, createTranslator } from '@/lib/i18n';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import FeedbackMenu from '@/components/feedback-menu';
import FeedbackForm from '@/components/feedback-form';
import { requestShellWindow } from '@/components/mobile-tab-bar';

const THEME_KEY = 'liquid-bookshelf:theme';
export const PROFILE_LANGUAGE_COOKIE = 'liquid-bookshelf-language';

function applyTheme(preference) {
  try { localStorage.setItem(THEME_KEY, preference); } catch { /* Storage may be unavailable. */ }
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = preference === 'system' ? (dark ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = preference;
  document.documentElement.dataset.resolvedTheme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

// The same account menu as in the library, for the profile page: appearance, language,
// feedback, legal pages and sign out. Feedback opens here, without leaving the page.
export function ProfileAccountMenu({ trigger, userId, username, email, profilePath, language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('main');
  const [theme, setTheme] = useState('system');
  const [feedback, setFeedback] = useState('');
  const root = useRef(null);
  const button = useRef(null);
  const menu = useRef(null);
  const [position, setPosition] = useState(null);
  // The shared .account-menu is fixed-positioned from --app-menu-top/left: pin it under the
  // picture, right edges aligned.
  useLayoutEffect(() => {
    if (!open || !button.current || !menu.current) return;
    const rect = button.current.getBoundingClientRect();
    setPosition({ '--app-menu-top': `${Math.round(rect.bottom + 8)}px`, '--app-menu-left': `${Math.max(12, Math.round(rect.right - menu.current.offsetWidth))}px` });
  }, [open, view]);
  useEffect(() => { try { setTheme(localStorage.getItem(THEME_KEY) || 'system'); } catch { /* Defaults to system. */ } }, []);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!root.current?.contains(event.target)) { setOpen(false); setView('main'); } };
    const escape = (event) => { if (event.key === 'Escape') { setOpen(false); setView('main'); } };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [open]);

  async function chooseLanguage(code) {
    document.cookie = `${PROFILE_LANGUAGE_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
    if (supabase && userId) await supabase.from('profiles').update({ app_language: code }).eq('user_id', userId);
    setOpen(false); setView('main');
    router.refresh();
  }
  async function signOut() {
    await supabase?.auth.signOut();
    window.location.assign('/');
  }
  const row = (icon, label, onClick, extra = null, key) => <button key={key} type="button" className="account-menu-row" role="menuitem" onClick={onClick}><span>{icon} {label}</span>{extra}</button>;
  return (
    <div className="profile-account" ref={root}>
      <button ref={button} type="button" className="profile-topbar-avatar" aria-label={t('profileAccountMenu')} aria-expanded={open} onClick={() => { setOpen((value) => !value); setView('main'); }}>{trigger}</button>
      {open && (
        <div ref={menu} className="account-menu glass profile-account-menu" role="menu" style={position || { visibility: 'hidden' }}>
          {view === 'main' && <>
            <div className="account-menu-profile">
              <a href={profilePath} className="account-menu-avatar-link" aria-label={t('viewProfile')}>{trigger}</a>
              <div><strong>{username}</strong>{email && <span>{email}</span>}<a href={profilePath}>{t('viewProfile')}</a></div>
            </div>
            <div className="account-menu-section">
              <span className="menu-section-label">{t('menuSettings')}</span>
              <a className="account-menu-row" role="menuitem" href="/?open=profile" onClick={(event) => { if (requestShellWindow('profile')) { event.preventDefault(); setOpen(false); setView('main'); } }}><span><UserRound size={16} /> {t('accountSettings')}</span><ChevronRight size={15} /></a>
              {row(<Palette size={16} />, t('appearance'), () => setView('appearance'), <><small>{t(theme)}</small><ChevronRight size={15} /></>)}
              {row(<Globe2 size={16} />, t('language'), () => setView('language'), <><small>{appLanguages.find(([code]) => code === language)?.[1]}</small><ChevronRight size={15} /></>)}
              <a className="account-menu-row" role="menuitem" href="/"><span><Library size={16} /> {t('profileBackToLibrary')}</span></a>
            </div>
            <FeedbackMenu onOpenFeedback={(kind) => { setOpen(false); setFeedback(kind); }} t={t} />
            <div className="account-menu-section"><span className="menu-section-label">{t('legalMenuLabel')}</span>
              <a className="account-menu-row" role="menuitem" href="/terms" target="_blank" rel="noopener"><span><FileText size={16} /> {t('termsOfService')}</span></a>
              <a className="account-menu-row" role="menuitem" href="/privacy" target="_blank" rel="noopener"><span><LockKeyhole size={16} /> {t('privacyPolicy')}</span></a>
            </div>
            <div className="account-menu-section danger-section">
              <button type="button" className="account-menu-row danger" role="menuitem" onClick={signOut}><span><LogOut size={16} /> {t('signOut')}</span></button>
            </div>
          </>}
          {view !== 'main' && <div className="account-menu-section">
            <button type="button" className="account-back-row" onClick={() => setView('main')}><ChevronLeft size={16} /> {t('back')}</button>
            {view === 'appearance' && ['system', 'light', 'dark'].map((value) => row(null, t(value), () => { applyTheme(value); setTheme(value); }, theme === value ? <Check size={16} /> : null, value))}
            {view === 'language' && appLanguages.map(([code, label]) => row(null, label, () => chooseLanguage(code), language === code ? <Check size={16} /> : null, code))}
          </div>}
        </div>
      )}
      {feedback && createPortal(<FeedbackForm kind={feedback} t={t} onClose={() => setFeedback('')} onSuccess={() => setFeedback('')} />, document.body)}
    </div>
  );
}

// Your own profile: a gear that opens Settings over the page (the app is around it), or the
// library's Settings when it isn't.
export function ProfileSettingsButton({ label }) {
  return (
    <a href="/?open=settings" className="icon-button soft profile-settings-button" aria-label={label} title={label}
      onClick={(event) => { if (requestShellWindow('settings')) event.preventDefault(); }}>
      <Settings size={20} />
    </a>
  );
}
