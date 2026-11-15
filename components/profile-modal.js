'use client';
// Settings → Profile & Account: picture, username, the profile page (banner, bio, favourites, who can see it),
// then email and password. One Save button saves everything that changed.
import { useEffect, useMemo, useState } from 'react';
import { revokeLocalObjectUrl } from '@/lib/ui/local-object-urls';
import Link from 'next/link';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Mail,
  UserRound,
  X,
} from 'lucide-react';
import { ImageAdjuster } from '@/components/image-adjuster';
import { normalizeAppLanguage } from '@/lib/i18n';
import { BusyLabel } from '@/components/busy-dots';
import { APP_DISPLAY_VERSION } from '@/lib/release';
import { defaultAvatarOptions } from '@/lib/ui/default-avatars';
import { profilePath } from '@/lib/profile/view';
import { createLocalImagePreview, isValidUsernameValue } from '@/lib/library-helpers';
import { Avatar } from '@/components/book-cover';
import { EmailChangePanel, PasswordChangePanel, UsernameInput } from '@/components/account-forms';
import { useProfileDetailsEditor } from '@/components/reader-profile-editor';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';

const avatarLabelKeys = {
  'male-1': 'avatarMale1', 'male-2': 'avatarMale2', 'male-3': 'avatarMale3', 'male-4': 'avatarMale4',
  'female-1': 'avatarFemale1', 'female-2': 'avatarFemale2', 'female-3': 'avatarFemale3', 'female-4': 'avatarFemale4',
};

export function ProfileModal({ fromSettings = false, email, profileImage, profileAvatarId, profileAvatarPath, username, appLanguage, identities, onConnectProvider, onDisconnectProvider, onSubmitEmailChange, onSubmitPasswordChange, onClose, onSave, t }) {
  const [profileView, setProfileView] = useState('main');
  const [draftUsername, setDraftUsername] = useState(username || '');
  const [draftAppLanguage, setDraftAppLanguage] = useState(normalizeAppLanguage(appLanguage));
  const [draftImage, setDraftImage] = useState(profileImage || '');
  const [draftFile, setDraftFile] = useState(null);
  const [draftAvatarPath, setDraftAvatarPath] = useState(profileAvatarPath || '');
  const [draftAvatarId, setDraftAvatarId] = useState(profileAvatarId || defaultAvatarOptions[0].id);
  const [savedProfile, setSavedProfile] = useState(() => ({
    username: username || '',
    profileImage: profileImage || '',
    profileAvatarPath: profileAvatarPath || '',
    profileAvatarId: profileAvatarPath ? '' : (profileAvatarId || defaultAvatarOptions[0].id),
    appLanguage: normalizeAppLanguage(appLanguage),
  }));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [usernameAvailability, setUsernameAvailability] = useState('idle');
  const [serverSaveState, setServerSaveState] = useState(profileAvatarPath ? 'saved' : 'idle');
  const hasPendingCustomAvatar = Boolean(draftFile);
  const mainDirty = draftUsername !== savedProfile.username;
  const avatarDirty =
    draftAvatarPath !== savedProfile.profileAvatarPath ||
    draftAvatarId !== savedProfile.profileAvatarId ||
    draftAppLanguage !== savedProfile.appLanguage ||
    hasPendingCustomAvatar;
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const details = useProfileDetailsEditor({ username: savedProfile.username, supabase, t });
  const dirty = mainDirty || details.dirty;

  const usernameChanged = draftUsername.trim().toLowerCase() !== (savedProfile.username || '').trim().toLowerCase();
  const usernameCanSave = !usernameChanged || usernameAvailability === 'available';

  useEffect(() => {
    const nextSaved = {
      username: username || '',
      profileImage: profileImage || '',
      profileAvatarPath: profileAvatarPath || '',
      profileAvatarId: profileAvatarPath ? '' : (profileAvatarId || defaultAvatarOptions[0].id),
      appLanguage: normalizeAppLanguage(appLanguage),
    };
    setSavedProfile(nextSaved);
    setDraftUsername(nextSaved.username);
    setDraftImage(nextSaved.profileImage);
    setDraftAvatarPath(nextSaved.profileAvatarPath);
    setDraftAvatarId(nextSaved.profileAvatarId);
    setDraftAppLanguage(nextSaved.appLanguage);
    setDraftFile(null);
    setProfileError('');
    setUsernameAvailability('idle');
    setServerSaveState(profileAvatarPath ? 'saved' : 'idle');
  }, [appLanguage, profileAvatarId, profileAvatarPath, profileImage, username]);

  useEffect(() => {
    const nextUsername = draftUsername.trim();
    const changed = nextUsername.toLowerCase() !== (savedProfile.username || '').trim().toLowerCase();
    if (!changed) {
      setUsernameAvailability('idle');
      return undefined;
    }
    if (!nextUsername || !isValidUsernameValue(nextUsername)) {
      setUsernameAvailability(nextUsername ? 'invalid' : 'idle');
      return undefined;
    }

    setUsernameAvailability('checking');
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/auth/username-availability', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: nextUsername }),
          signal: controller.signal,
        });
        const result = await response.json();
        setUsernameAvailability(result.available ? 'available' : (result.invalid ? 'invalid' : (result.unavailable || !response.ok ? 'unavailable' : 'taken')));
      } catch (error) {
        if (error?.name !== 'AbortError') setUsernameAvailability('unavailable');
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draftUsername, savedProfile.username]);

  useEffect(() => {
    function closeOnEscape(event) {
      if (event.key === 'Escape') closeProfile();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [dirty, saving, draftUsername, draftAvatarPath, draftAvatarId, draftAppLanguage, draftFile, profileView]);

  useEffect(() => {
    return () => {
      revokeLocalObjectUrl(draftImage);
    };
  }, [draftImage]);

  function closeProfile() {
    if (profileView !== 'main') {
      resetChildDraft();
      return;
    }
    if (!dirty) {
      onClose();
      return;
    }
    setConfirmDiscard(true);
  }

  function resetChildDraft() {
    revokeLocalObjectUrl(draftImage);
    setDraftImage(savedProfile.profileImage);
    setDraftAvatarPath(savedProfile.profileAvatarPath);
    setDraftAvatarId(savedProfile.profileAvatarId || defaultAvatarOptions[0].id);
    setDraftFile(null);
    setProfileError('');
    setServerSaveState(savedProfile.profileAvatarPath ? 'saved' : 'idle');
    setProfileView('main');
  }

  const [adjustingPicture, setAdjustingPicture] = useState(null);
  async function useDraftProfileImage(file) {
    setProfileError('');
    setServerSaveState('idle');
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileError(t('chooseImageFile'));
      return;
    }
    try {
      const previewUrl = await createLocalImagePreview(file);
      revokeLocalObjectUrl(draftImage);
      setDraftImage(previewUrl);
      setDraftFile(file);
      setDraftAvatarId('');
      setDraftAvatarPath('');
    } catch {
      setProfileError(t('chooseImageFile'));
    }
  }

  // Username first (the profile details are looked up by it), then the profile page fields.
  async function saveAll() {
    if (saving) return false;
    if (mainDirty && !(await saveChanges())) return false;
    if (!details.dirty) return true;
    setSaving(true);
    const saved = await details.save();
    setSaving(false);
    return saved;
  }

  async function saveChanges() {
    if ((!mainDirty && !avatarDirty) || saving || !usernameCanSave) return false;
    setProfileError('');
    setSaving(true);
    setServerSaveState('saving');
    const avatarMode = draftFile ? 'custom_upload' : (draftAvatarId ? 'builtin' : 'existing_custom');
    const nextProfile = {
      username: draftUsername.trim(),
      profileFile: draftFile,
      avatarMode,
      profileAvatarPath: avatarMode === 'existing_custom' ? draftAvatarPath : '',
      profileAvatarId: draftAvatarId,
      appLanguage: draftAppLanguage,
    };
    const saved = await onSave(nextProfile);
    setSaving(false);
    if (saved) {
      setSavedProfile(saved);
      setDraftUsername(saved.username);
      setDraftImage(saved.profileImage);
      setDraftAvatarPath(saved.profileAvatarPath);
      setDraftAvatarId(saved.profileAvatarPath ? '' : (saved.profileAvatarId || defaultAvatarOptions[0].id));
      setDraftAppLanguage(normalizeAppLanguage(saved.appLanguage));
      setDraftFile(null);
      setServerSaveState(saved.profileAvatarPath ? 'saved' : 'idle');
      return true;
    } else {
      revokeLocalObjectUrl(draftImage);
      setDraftImage(savedProfile.profileImage);
      setDraftAvatarPath(savedProfile.profileAvatarPath);
      setDraftAvatarId(savedProfile.profileAvatarId || defaultAvatarOptions[0].id);
      setDraftAppLanguage(savedProfile.appLanguage);
      setDraftFile(null);
      setServerSaveState('failed');
      setProfileError(t('profilePictureSaveFailed'));
      return false;
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onPointerDown={closeProfile}>
      <section className="profile-modal glass" onPointerDown={(event) => event.stopPropagation()}>
        {adjustingPicture && (
          <ImageAdjuster
            file={adjustingPicture}
            shape="circle"
            aspect={1}
            outputWidth={512}
            title={t('adjustPictureTitle')}
            onCancel={() => setAdjustingPicture(null)}
            onDone={(adjusted) => { setAdjustingPicture(null); useDraftProfileImage(adjusted); }}
            t={t}
          />
        )}
        {/* Back sits in the header, beside the title of the page you are on: from a sub-page back to
            Account, and from Account back to Settings when it was opened there. */}
        <div className="modal-header editor-header settings-subpage-header">
          {(profileView !== 'main' || fromSettings) && <button type="button" className="icon-button soft settings-back" onClick={closeProfile} title={t('back')} aria-label={t('back')}><ChevronLeft size={20} /></button>}
          <h2>{profileView === 'main' ? t('profileAndAccount') : profileView === 'avatar' ? t('editProfilePicture') : profileView === 'email' ? t('changeEmailAddress') : t('changePassword')}</h2>
          {profileView === 'main' && !fromSettings && <button type="button" className="icon-button soft" onClick={closeProfile} title={t('close')} aria-label={t('close')}><X size={18} /></button>}
        </div>
        {profileView === 'main' && (
          <>
            {/* Who you are, then two grouped lists (profile, sign-in) like a phone's settings. */}
            <div className="account-identity">
              <button type="button" className="profile-avatar-button" onClick={() => setProfileView('avatar')} aria-label={t('editProfilePicture')}>
                <Avatar email={email} src={draftImage} avatarId={draftAvatarId} username={draftUsername} large />
                <span className="profile-avatar-camera"><Camera size={14} /></span>
              </button>
              <div className="account-identity-text">
                <strong>{savedProfile.username || t('readerFallback')}</strong>
                <span>{email || t('notSignedIn')}</span>
              </div>
              {profilePath(savedProfile.username) && <Link className="soft-button account-view-profile" href={profilePath(savedProfile.username)}><UserRound size={15} /> {t('viewProfile')}</Link>}
            </div>
            <section className="account-group" aria-labelledby="account-profile-title">
              <h3 id="account-profile-title">{t('accountProfileSection')}</h3>
              <div className="account-list">
                <label className="account-row account-row-field" htmlFor="profile-username">
                  <span className="account-row-label">{t('username')}</span>
                  <UsernameInput id="profile-username" name="profile-username" value={draftUsername} onChange={setDraftUsername} status={usernameAvailability} invalid={usernameAvailability === 'taken' || usernameAvailability === 'invalid'} t={t} />
                </label>
                <button type="button" className="account-row" onClick={() => setProfileView('avatar')}>
                  <span className="account-row-label">{t('accountPicture')}</span>
                  <span className="account-row-value"><Avatar email={email} src={draftImage} avatarId={draftAvatarId} username={draftUsername} /></span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              {['invalid', 'unavailable'].includes(usernameAvailability) && <p className="profile-inline-status taken">{t(usernameAvailability === 'invalid' ? 'usernameRules' : 'usernameAvailabilityUnavailable')}</p>}
            </section>
            {details.fields}
            <section className="account-group" aria-labelledby="account-signin-title">
              <h3 id="account-signin-title">{t('accountSignInSection')}</h3>
              <div className="account-list">
                <button type="button" className="account-row" onClick={() => setProfileView('email')}>
                  <span className="account-row-label"><Mail size={16} /> {t('email')}</span>
                  <span className="account-row-value">{email}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <button type="button" className="account-row" onClick={() => setProfileView('password')}>
                  <span className="account-row-label"><LockKeyhole size={16} /> {t('password')}</span>
                  <span className="account-row-value">{t('changePassword')}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                {['google'].map((provider) => {
                  const connected = Boolean(identities?.find((item) => item.provider === provider));
                  return (
                    <div className="account-row" key={provider}>
                      <span className="account-row-label"><img className="oauth-provider-mark google" src="/assets/google-icon.jpg" alt="" aria-hidden="true" /> Google</span>
                      <span className={`account-row-value${connected ? ' connected' : ''}`}>{connected ? t('connected') : t('notConnected')}</span>
                      {connected
                        ? <button type="button" className="ghost-button account-row-action" onClick={() => onDisconnectProvider(provider)} disabled={(identities || []).length <= 1}>{t('disconnect')}</button>
                        : <button type="button" className="soft-button account-row-action" onClick={() => onConnectProvider(provider)}>{t('connect')}</button>}
                    </div>
                  );
                })}
              </div>
            </section>
            {dirty && (
              <div className="profile-save-row account-save-bar">
                <button type="button" className="ghost-button" onClick={() => { setDraftUsername(savedProfile.username); details.reset(); }} disabled={saving}>{t('cancel')}</button>
                <button type="button" className="primary-button" onClick={saveAll} disabled={saving || (mainDirty && !usernameCanSave)}>
                  <BusyLabel busy={saving} busyLabel={t('saving')}><Check size={17} /> {t('saveChanges')}</BusyLabel>
                </button>
              </div>
            )}
            <div className="profile-version" aria-label={`Liquid Bookshelf ${APP_DISPLAY_VERSION}`}>
              Liquid Bookshelf {APP_DISPLAY_VERSION}
            </div>
          </>
        )}
        {profileView === 'email' && (
          <EmailChangePanel currentEmail={email || ''} onBack={() => setProfileView('main')} onSubmit={onSubmitEmailChange} t={t} />
        )}
        {profileView === 'password' && (
          <PasswordChangePanel
            onBack={() => setProfileView('main')}
            onSubmit={async (...args) => {
              const result = await onSubmitPasswordChange(...args);
              if (result?.ok) setProfileView('main');
              return result;
            }}
            t={t}
          />
        )}
        {profileView === 'avatar' && (
          <div className="profile-edit-section">
            <div className="profile-picture-preview"><Avatar email={email} src={draftImage} avatarId={draftAvatarId} username={draftUsername} large /></div>
            <div className="avatar-picker" aria-label={t('defaultProfilePictures')}>
            {defaultAvatarOptions.map((avatar) => (
              <button
                key={avatar.id}
                type="button"
                className={draftAvatarId === avatar.id && !draftImage ? 'selected' : ''}
                onClick={() => {
                  revokeLocalObjectUrl(draftImage);
                  setDraftAvatarId(avatar.id);
                  setDraftImage('');
                  setDraftAvatarPath('');
                  setDraftFile(null);
                  setProfileError('');
                  setServerSaveState('idle');
                }}
                title={t(avatarLabelKeys[avatar.id] || 'defaultProfilePictures')}
              >
                <Avatar email={email} username={draftUsername} avatarId={avatar.id} />
              </button>
            ))}
            </div>
            <label className="file-picker">
            <Camera size={16} />
            {t('changeProfilePicture')}
            <input type="file" accept="image/*" onChange={(event) => { const picked = event.target.files?.[0]; event.target.value = ''; if (picked) setAdjustingPicture(picked); }} />
            </label>
            {hasPendingCustomAvatar && <p className="profile-sync-note">{t('customImageSelected')}</p>}
            {serverSaveState === 'saving' && <p className="profile-server-state">{t('savingAvatarToServer')}</p>}
            {profileError && <p className="profile-error">{profileError}</p>}
            <div className="confirm-actions profile-child-actions">
              <button type="button" className="ghost-button" onClick={resetChildDraft}><ChevronLeft size={16} /> {t('back')}</button>
              <button type="button" className="primary-button" onClick={async () => { const saved = await saveChanges(); if (saved) setProfileView('main'); }} disabled={!avatarDirty || saving}>
                <BusyLabel busy={saving} busyLabel={t('saving')}><Check size={17} /> {t('saveChanges')}</BusyLabel>
              </button>
            </div>
          </div>
        )}
        {profileView === 'main' && profileError && <p className="profile-error">{profileError}</p>}
        {profileView === 'main' && confirmDiscard && (
          <div className="confirm-backdrop" onPointerDown={() => setConfirmDiscard(false)}>
            <div className="confirm-dialog glass" onPointerDown={(event) => event.stopPropagation()}>
              <h3>{t('discardChanges')}</h3>
              <p className="confirm-message">{t('discardChangesMessage')}</p>
              <div className="confirm-actions">
                <button type="button" className="primary-button" onClick={async () => { const saved = await saveAll(); if (saved) { setConfirmDiscard(false); onClose(); } }}>{t('save')}</button>
                <button type="button" className="danger-button" onClick={onClose}>{t('discard')}</button>
                <button type="button" className="ghost-button" onClick={() => setConfirmDiscard(false)}>{t('cancel')}</button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
