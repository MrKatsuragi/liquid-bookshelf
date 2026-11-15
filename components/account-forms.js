'use client';
// Sign-in pieces: the logo, username and password fields, Google button, password reset and email change.
import { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, XCircle, ChevronLeft, Eye, EyeOff, Globe2 } from 'lucide-react';
import Dropdown from '@/components/dropdown';
import { appLanguages } from '@/lib/i18n';
import { friendlyErrorKey } from '@/lib/ui/friendly-error';
import { LEGAL_VERSION } from '@/lib/legal';
import { BusyLabel } from '@/components/busy-dots';
import { isValidUsernameValue } from '@/lib/library-helpers';

export function AppLogo() {
  return (
    <span className="app-logo" aria-hidden="true">
      <img src="/liquid-bookshelf-logo.png" alt="" />
    </span>
  );
}

// A username box with its availability shown inside it: a green check when it's free, a red cross
// when it's taken or breaks the rules.
export function UsernameInput({ id, name, value, onChange, status, invalid = false, autoFocus = false, t }) {
  const bad = status === 'taken' || status === 'invalid';
  const label = status === 'available' ? t('usernameAvailable') : status === 'taken' ? t('usernameTaken') : status === 'invalid' ? t('usernameRules') : '';
  return (
    <span className="username-field">
      <input id={id} name={name} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus={autoFocus} value={value} onChange={(event) => onChange(event.target.value)} placeholder={t('username')} aria-invalid={invalid || bad || undefined} aria-describedby={label ? `${id}-status` : undefined} />
      {label && (
        <span id={`${id}-status`} className={`username-status-icon ${bad ? 'taken' : 'available'}`} role="img" aria-label={label} title={label}>
          {bad ? <XCircle size={20} /> : <CheckCircle2 size={20} />}
        </span>
      )}
    </span>
  );
}

// Checks a username against the server while it's being typed (debounced).
function useUsernameAvailability(value, enabled = true) {
  const [status, setStatus] = useState('idle');
  useEffect(() => {
    const trimmed = value.trim();
    if (!enabled || !trimmed) { setStatus('idle'); return undefined; }
    if (!isValidUsernameValue(trimmed)) { setStatus('invalid'); return undefined; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus('checking');
      try {
        const response = await fetch('/api/auth/username-availability', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: trimmed }), signal: controller.signal });
        const result = await response.json();
        setStatus(result.available ? 'available' : (result.invalid ? 'invalid' : (result.unavailable || !response.ok ? 'unavailable' : 'taken')));
      } catch (error) {
        if (error?.name !== 'AbortError') setStatus('unavailable');
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [value, enabled]);
  return [status, setStatus];
}

// First step for accounts without a username (Google sign-ups): choose one before anything else,
// and accept the Terms in the same step when they haven't yet.
export function UsernameSetupPrompt({ supabase, userId, legalPending, onDone, onSignOut, t }) {
  const [value, setValue] = useState('');
  const [accept, setAccept] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useUsernameAvailability(value);
  const usernameInvalid = tried && (!isValidUsernameValue(value) || status === 'taken');
  const legalInvalid = tried && legalPending && !accept;

  async function save(event) {
    event.preventDefault();
    if (saving || !supabase) return;
    setTried(true);
    setError('');
    const nextUsername = value.trim();
    if (!isValidUsernameValue(nextUsername)) { setError(t('usernameRules')); return; }
    if (status === 'taken') { setError(t('usernameTaken')); return; }
    if (legalPending && !accept) { setError(t('legalAcceptFirst')); return; }
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from('profiles').upsert({ user_id: userId, username: nextUsername }).select('username').single();
      if (saveError) {
        const taken = saveError.code === '23505' || /profiles_username_ci_key|duplicate|unique/i.test(saveError.message || '');
        if (taken) setStatus('taken');
        setError(taken ? t('usernameTaken') : t(friendlyErrorKey(saveError)));
        return;
      }
      let nextUser = null;
      if (legalPending) {
        const { data, error: legalError } = await supabase.auth.updateUser({ data: { username: nextUsername, legal_version: LEGAL_VERSION, legal_accepted_at: new Date().toISOString() } });
        if (legalError) { setError(t(friendlyErrorKey(legalError))); return; }
        nextUser = data?.user || null;
      }
      onDone(nextUsername, nextUser);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop legal-prompt-backdrop" role="dialog" aria-modal="true" aria-labelledby="username-setup-title">
      <form className="legal-prompt username-setup auth-stack" onSubmit={save} noValidate>
        <h2 id="username-setup-title">{t('usernameSetupTitle')}</h2>
        <p>{t('usernameSetupBody')}</p>
        <label className={`auth-field${usernameInvalid ? ' invalid' : ''}`} htmlFor="username-setup-input">
          {t('username')}
          <UsernameInput id="username-setup-input" name="username" value={value} onChange={setValue} status={status} invalid={usernameInvalid} autoFocus t={t} />
        </label>
        {legalPending && (
          <label className={`legal-accept${legalInvalid ? ' invalid' : ''}`}>
            <input type="checkbox" checked={accept} onChange={(event) => setAccept(event.target.checked)} aria-invalid={legalInvalid || undefined} />
            <span>{t('legalAgreePrefix')} <a href="/terms" target="_blank" rel="noopener">{t('termsOfService')}</a> {t('legalAnd')} <a href="/privacy" target="_blank" rel="noopener">{t('privacyPolicy')}</a>{t('legalAgreeSuffix')}</span>
          </label>
        )}
        {error && <p className="login-error" role="alert">{error}</p>}
        <div className="legal-prompt-actions">
          <button type="button" className="ghost-button" onClick={onSignOut} disabled={saving}>{t('signOut')}</button>
          <button type="submit" className="primary-button" disabled={saving}><BusyLabel busy={saving} label={t('continue')} /></button>
        </div>
      </form>
    </div>
  );
}

export function PasswordField({ id, name, autoComplete, value, onValueChange, placeholder, visible, onToggle, t, invalid = false, required = false, inputRef: providedInputRef, enterKeyHint, onEnter }) {
  const [capsLock, setCapsLock] = useState(false);
  const generatedId = useId();
  const warningId = `${id || generatedId}-caps-lock`;
  const updateCapsLock = event => setCapsLock(Boolean(event.getModifierState?.('CapsLock')));
  const localInputRef = useRef(null);
  const inputRef = providedInputRef || localInputRef;

  function toggleVisibility() {
    const input = inputRef.current;
    const hadFocus = document.activeElement === input;
    const selectionStart = input?.selectionStart ?? value.length;
    const selectionEnd = input?.selectionEnd ?? value.length;
    onToggle();
    if (!hadFocus) return;
    window.requestAnimationFrame(() => {
      if (document.activeElement !== input) input?.focus({ preventScroll: true });
      try {
        input?.setSelectionRange(selectionStart, selectionEnd);
      } catch {
        // Some mobile browsers briefly reject selection restoration during a type change.
      }
    });
  }

  return (
    <span className="password-field">
      <input
        ref={inputRef}
        id={id || generatedId}
        name={name}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onValueChange?.(event.target.value)}
        placeholder={placeholder}
        type={visible ? 'text' : 'password'}
        required={required}
        enterKeyHint={enterKeyHint}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        onKeyDown={(event) => { updateCapsLock(event); if (event.key === 'Enter' && onEnter) { event.preventDefault(); onEnter(event); } }}
        onKeyUp={updateCapsLock}
        onBlur={() => setCapsLock(false)}
        aria-describedby={capsLock ? warningId : undefined}
        aria-invalid={invalid || undefined}
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? t('hidePassword') : t('showPassword')}
        title={visible ? t('hidePassword') : t('showPassword')}
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggleVisibility}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
      {capsLock && <span id={warningId} className="caps-lock-warning" role="status">{t('capsLockOn')}</span>}
    </span>
  );
}

export function OAuthButtons({ onProvider, t }) {
  return (
    <div className="oauth-buttons">
      <button type="button" className="oauth-button" onClick={() => onProvider('google')}>
        <img className="oauth-provider-mark google" src="/assets/google-icon.jpg" alt="" aria-hidden="true" />
        {t('continueWithGoogle')}
      </button>
    </div>
  );
}

export function EmailChangePanel({ currentEmail, onBack, onSubmit, t }) {
  const [newEmail, setNewEmail] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setSaving(true);
    const saved = await onSubmit(newEmail);
    setSaving(false);
    if (!saved) setConfirming(false);
  }

  return (
    <form className="profile-edit-section email-change-dialog" onSubmit={submit}>
        <p className="confirm-message">{t('emailChangeExplanation')}</p>
        <label className="auth-field" htmlFor="current-email">
          {t('currentEmail')}
          <input id="current-email" value={currentEmail} disabled readOnly />
        </label>
        <label className="auth-field" htmlFor="new-email">
          {t('newEmail')}
          <input
            id="new-email"
            value={newEmail}
            onChange={(event) => {
              setNewEmail(event.target.value);
              setConfirming(false);
            }}
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            required
          />
        </label>
        {confirming && <p className="profile-sync-note">{t('emailChangeConfirmation')}</p>}
        <div className="confirm-actions profile-child-actions">
          <button type="button" className="ghost-button" onClick={onBack}>
            <ChevronLeft size={16} /> {t('back')}
          </button>
          <button type="submit" className="primary-button" disabled={saving || !newEmail.trim()}>
            <BusyLabel busy={saving} label={confirming ? t('confirmEmailChange') : t('continue')} busyLabel={t('saving')} />
          </button>
        </div>
      </form>
  );
}

// The new-password page after a reset link: the sign-in page's own layout and card, with the
// two password fields, Save and Back to sign in.
export function RecoveryPage({ onSubmit, onCancel, appLanguage, onLanguageChange, dismissGuard, t }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // Each box has its own eye.
  const [newVisible, setNewVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setError(newPassword.length < 8 ? t('passwordRules') : t('passwordsMustMatch'));
      return;
    }
    setSaving(true);
    const result = await onSubmit(newPassword);
    setSaving(false);
    if (!result?.ok) setError(result?.error || t('passwordChangeFailed'));
  }
  return (
    <section className="auth-welcome">
      <div className="auth-language-control auth-language-control-page">
        <Dropdown value={appLanguage} options={appLanguages.map(([value, label]) => ({ value, label }))} onChange={onLanguageChange} label={t('language')} leadingIcon={<Globe2 size={15} />} dismissGuard={dismissGuard} compact />
      </div>
      <div className="auth-layout">
        <div className="auth-copy">
          <span className="auth-brand"><AppLogo />{t('appName')}</span>
          <h1>{t('privateLibraryCopy')}</h1>
          <p>{t('privateLibraryDescription')}</p>
        </div>
        <div className="glass auth-card">
          <div className="auth-page-heading"><h1>{t('chooseNewPassword')}</h1></div>
          <form onSubmit={submit} noValidate className="auth-stack">
            <p className="auth-reset-hint">{t('newPasswordHint')}</p>
            <label className="auth-field" htmlFor="recovery-password">
              {t('newPassword')}
              <PasswordField id="recovery-password" name="new-password" value={newPassword} onValueChange={(value) => { setNewPassword(value); setError(''); }} autoComplete="new-password" placeholder={t('newPassword')} visible={newVisible} onToggle={() => setNewVisible((current) => !current)} t={t} enterKeyHint="next" />
            </label>
            <label className="auth-field" htmlFor="recovery-confirm">
              {t('confirmPassword')}
              <PasswordField id="recovery-confirm" name="confirm-password" value={confirmPassword} onValueChange={(value) => { setConfirmPassword(value); setError(''); }} autoComplete="new-password" placeholder={t('confirmPassword')} visible={confirmVisible} onToggle={() => setConfirmVisible((current) => !current)} t={t} enterKeyHint="go" />
            </label>
            <p className="login-error" role="alert">{error}</p>
            <button type="submit" className="primary-button" disabled={saving || !newPassword}><BusyLabel busy={saving} label={t('saveNewPassword')} busyLabel={t('saving')} /></button>
            <button type="button" className="auth-footer-action auth-back-button" onClick={onCancel} disabled={saving}><ChevronLeft size={16} /> {t('backToSignIn')}</button>
          </form>
        </div>
      </div>
    </section>
  );
}

export function PasswordChangePanel({ onBack, onSubmit, t }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setError(newPassword.length < 8 ? t('passwordRules') : t('passwordsMustMatch'));
      return;
    }
    setSaving(true);
    const result = await onSubmit(currentPassword, newPassword);
    setSaving(false);
    if (!result || result.ok === false) setError(result?.error || t('passwordChangeFailed'));
  }

  return (
    <form className="profile-edit-section email-change-dialog" onSubmit={submit}>
        <label className="auth-field">
          {t('currentPassword')}
          <small className="field-helper">{t('currentPasswordHint')}</small>
          <PasswordField value={currentPassword} onValueChange={setCurrentPassword} autoComplete="current-password" visible={currentPasswordVisible} onToggle={() => setCurrentPasswordVisible((current) => !current)} t={t} />
        </label>
        <label className="auth-field">
          {t('newPassword')}
          <PasswordField value={newPassword} onValueChange={setNewPassword} autoComplete="new-password" visible={passwordVisible} onToggle={() => setPasswordVisible((current) => !current)} t={t} />
        </label>
        <label className="auth-field">
          {t('confirmPassword')}
          <PasswordField value={confirmPassword} onValueChange={setConfirmPassword} autoComplete="new-password" visible={confirmationVisible} onToggle={() => setConfirmationVisible((current) => !current)} t={t} />
        </label>
        {error && <p className="profile-error">{error}</p>}
        <div className="confirm-actions profile-child-actions">
          <button type="button" className="ghost-button" onClick={onBack}>
            <ChevronLeft size={16} /> {t('back')}
          </button>
          <button type="submit" className="primary-button" disabled={saving || !currentPassword}>
            <BusyLabel busy={saving} label={t('changePassword')} busyLabel={t('saving')} />
          </button>
        </div>
      </form>
  );
}
