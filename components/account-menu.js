'use client';
// The account menu and the Settings page (appearance, language, country, export, sign out).
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Globe2,
  ArrowUpRight,
  Shield,
  MessageSquare,
  Settings2,
  LockKeyhole,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Sun,
  UserRound,
  X,
  FlaskConical,
} from 'lucide-react';
import FeedbackMenu from '@/components/feedback-menu';
import Dropdown from '@/components/dropdown';
import { countryNames, filterCountryOptions } from '@/lib/book-search/country';
import { appLanguages } from '@/lib/i18n';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { profilePath } from '@/lib/profile/view';
import { Avatar } from '@/components/book-cover';

const themeOptions = [
  ['light', Sun, 'Light'],
  ['dark', Moon, 'Dark'],
  ['system', Monitor, 'System'],
];

function CountryPicker({ value, locale, onChange, t }) {
  const [query, setQuery] = useState('');
  const countries = useMemo(() => countryNames(locale), [locale]);
  const options = useMemo(() => filterCountryOptions(countries, query), [countries, query]);
  const selected = countries.find((option) => option.code === value);
  return (
    <div className="country-picker">
      <div className="country-picker-current" aria-live="polite">
        <span>{t('currentCountry')}</span>
        <strong>{selected?.name || t('countryUnset')}</strong>
      </div>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('countrySearchPlaceholder')}
        aria-label={t('countrySearchPlaceholder')}
      />
      <div className="country-options" role="listbox" aria-label={t('countryRegion')}>
        {options.map((option) => (
          <button
            type="button"
            key={option.code}
            role="option"
            aria-selected={option.code === value}
            className={option.code === value ? 'selected' : ''}
            onClick={() => onChange(option.code)}
          >
            <span>{option.name}</span>
            <small>{option.code}</small>
            {option.code === value && <Check size={14} />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AccountMenu({
  variant = 'menu',
  onClose,
  dismissGuard,
  onOpenFeedback,
  isFeedbackAdmin,
  refObject,
  style,
  view,
  setView,
  email,
  username,
  profileImage,
  profileAvatarId,
  themePreference,
  onThemeChange,
  appLanguage,
  onLanguageChange,
  countryCode,
  onCountryChange,
  onEditProfile,
  onExport,
  onOpenTesterTools,
  testerButtonShown = true,
  onToggleTesterButton,
  onSignOut,
  t,
}) {
  const currentCountry = countryNames(appLanguage).find((option) => option.code === countryCode)?.name || t('countryUnset');

  // The menu (computers, from the toolbar picture) and the Settings page share these rows;
  // the page is a full screen on phones and a panel on computers.
  const page = variant === 'page';
  // Settings page on computers: a list of sections on the left; only the chosen one shows.
  const [section, setSection] = useState('settings');
  const shown = (id) => (section === id ? ' is-current' : '');
  const frame = (children) => page ? (
    <div className="modal-backdrop settings-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <section className="settings-page" role="dialog" aria-modal="true" aria-labelledby="settings-title" data-interaction-debug="settings-page">
        <header className="settings-heading settings-subpage-header">
          {view !== 'main' && <button type="button" className="icon-button soft settings-back" aria-label={t('back')} title={t('back')} onClick={() => setView('main')}><ChevronLeft size={20} /></button>}
          <h2 id="settings-title">{view === 'country' ? t('countryRegion') : t('settingsTitle')}</h2>
          <button type="button" className="icon-button soft" aria-label={t('close')} title={t('close')} onClick={onClose}><X size={19} /></button>
        </header>
        <div className="account-menu account-menu-page" ref={refObject}>{children}</div>
      </section>
    </div>
  ) : <div className="account-menu glass" ref={refObject} role="menu" style={style} data-interaction-debug="account-menu">{children}</div>;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!page) return undefined;
    const release = lockBodyScroll();
    const escape = (event) => { if (event.key === 'Escape') closeRef.current?.(); };
    document.addEventListener('keydown', escape);
    return () => { release(); document.removeEventListener('keydown', escape); };
  }, [page]);

  if (view === 'country') {
    return frame(
      <>
        {!page && <button type="button" className="account-back-row" onClick={() => setView('main')}>
          <ChevronRight size={15} />
          {t('countryRegion')}
        </button>}
        <div className="account-menu-section account-country-section">
          <CountryPicker value={countryCode} locale={appLanguage} onChange={onCountryChange} t={t} />
        </div>
      </>
    );
  }

  return frame(
    <>
      {/* Settings page: the first group is you (opens Profile & Account); your profile page is
          the You tab. The menu keeps the picture block; there your picture opens your profile page. */}
      {page && (
        <nav className="settings-nav" aria-label={t('settingsTitle')}>
          <button type="button" className="settings-nav-me" onClick={onEditProfile}>
            <Avatar email={email} username={username} src={profileImage} avatarId={profileAvatarId} />
            <span><strong>{username || t('profile')}</strong><small>{t('profileAndAccount')}</small></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          {[
            ['settings', Settings2, t('menuSettings')],
            ...(onOpenTesterTools ? [['admin', Shield, t('menuAdmin')]] : []),
            ['feedback', MessageSquare, t('feedbackMenuLabel')],
            ['legal', FileText, t('legalMenuLabel')],
            ['account', LogOut, t('menuAccount')],
          ].map(([id, Icon, label]) => (
            <button key={id} type="button" className={section === id ? 'settings-nav-item is-current' : 'settings-nav-item'} aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}><Icon size={18} aria-hidden="true" />{label}</button>
          ))}
        </nav>
      )}
      {page ? (
        <div className="account-menu-section account-profile-group" data-settings-section="profile">
          <button type="button" className="account-menu-row account-profile-row" onClick={onEditProfile}>
            <Avatar email={email} username={username} src={profileImage} avatarId={profileAvatarId} />
            <span className="account-profile-text"><strong>{username || t('profile')}</strong><small>{t('profileAndAccount')}</small></span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      ) : <div className="account-menu-profile">
        {profilePath(username) ? <Link href={profilePath(username)} className="account-menu-avatar-link" aria-label={t('viewProfile')}><Avatar email={email} username={username} src={profileImage} avatarId={profileAvatarId} large /></Link> : <Avatar email={email} username={username} src={profileImage} avatarId={profileAvatarId} large />}
        <div>
          <strong>{username || t('profile')}</strong>
          <span>{email}</span>
          {profilePath(username) ? <Link href={profilePath(username)}>{t('viewProfile')}</Link> : <button type="button" onClick={onEditProfile}>{t('editYourProfile')}</button>}
        </div>
      </div>}
      <div className={`account-menu-section${shown('settings')}`} data-settings-section="settings">
        <span className="menu-section-label">{t('menuSettings')}</span>
        {!page && <button type="button" className="account-menu-row" onClick={onEditProfile} role="menuitem">
          <span><UserRound size={16} /> {t('profileAndAccount')}</span>
          <ChevronRight size={15} />
        </button>}
        {/* Appearance is a three-way switch and Language a dropdown, right in the row. */}
        <div className="account-menu-row account-setting-row">
          <span><Palette size={16} /> {t('appearance')}</span>
          <div className="theme-switch" role="radiogroup" aria-label={t('appearance')}>
            {themeOptions.map(([value, Icon]) => (
              <button key={value} type="button" role="radio" aria-checked={(themePreference || 'system') === value} className={(themePreference || 'system') === value ? 'selected' : ''} onClick={() => onThemeChange(value)} aria-label={t(value)} title={t(value)}>
                <Icon size={16} />
              </button>
            ))}
          </div>
        </div>
        <div className="account-menu-row account-setting-row">
          <span><Globe2 size={16} /> {t('language')}</span>
          <Dropdown className="account-setting-dropdown" menuSize="view" value={appLanguage} options={appLanguages.map(([value, label]) => ({ value, label }))} onChange={onLanguageChange} label={t('language')} dismissGuard={dismissGuard} />
        </div>
        <button type="button" className="account-menu-row" onClick={() => setView('country')} role="menuitem">
          <span><Globe2 size={16} /> {t('countryRegion')}</span>
          <small>{currentCountry}</small>
          <ChevronRight size={15} />
        </button>
        <button type="button" className="account-menu-row" onClick={onExport} role="menuitem">
          <span><Download size={16} /> {t('exportLibrary')}</span>
        </button>
      </div>
      {/* Testers and the owner only: the round Tester tools button on or off; the owner also gets
          the admin page. */}
      {onOpenTesterTools && (
        <div className={`account-menu-section${shown('admin')}`} data-settings-section="admin">
          <span className="menu-section-label">{t('menuAdmin')}</span>
          {onToggleTesterButton && (
            <div className="account-menu-row account-setting-row">
              <span><FlaskConical size={16} /> {t('testerButtonSetting')}</span>
              <button type="button" role="switch" aria-checked={testerButtonShown} aria-label={t('testerButtonSetting')} className={testerButtonShown ? 'setting-switch on' : 'setting-switch'} onClick={onToggleTesterButton}><span /></button>
            </div>
          )}
          {isFeedbackAdmin && (
            <a className="account-menu-row" role="menuitem" href="/admin/feedback">
              <span><Shield size={16} /> {t('adminPage')}</span>
              <ArrowUpRight size={15} aria-hidden="true" className="menu-row-opens" />
            </a>
          )}
        </div>
      )}
      <div className={`settings-section-wrap${shown('feedback')}`} data-settings-section="feedback"><FeedbackMenu onOpenFeedback={onOpenFeedback} t={t} /></div>
      {/* Always within reach, however long the library is. */}
      <div className={`account-menu-section${shown('legal')}`} data-settings-section="legal"><span className="menu-section-label">{t('legalMenuLabel')}</span>
        <a className="account-menu-row" role="menuitem" href="/terms" target="_blank" rel="noopener"><span><FileText size={16} /> {t('termsOfService')}</span></a>
        <a className="account-menu-row" role="menuitem" href="/privacy" target="_blank" rel="noopener"><span><LockKeyhole size={16} /> {t('privacyPolicy')}</span></a>
      </div>
      <div className={`account-menu-section danger-section${shown('account')}`} data-settings-section="account">
        <span className="menu-section-label">{t('menuAccount')}</span>
        <button type="button" className="account-menu-row danger" onClick={onSignOut} role="menuitem">
          <span><LogOut size={16} /> {t('signOut')}</span>
        </button>
      </div>
    </>
  );
}
