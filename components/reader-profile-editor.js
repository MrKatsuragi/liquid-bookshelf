'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Check, Globe2, ImagePlus, Search, Trash2, Users, X } from 'lucide-react';
import { createTranslator } from '@/lib/i18n';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { profileImageUrl } from '@/lib/profile/view';
import { BusyLabel } from '@/components/busy-dots';
import ConfirmDialog from '@/components/confirm-dialog';
import { ImageAdjuster } from '@/components/image-adjuster';
import { ProfileCover } from '@/components/reader-profile';

export const PROFILE_EDIT_EVENT = 'liquid-bookshelf:profile-edit';

// Favourite books on a profile; the database allows the same number (profiles_favorites_limit).
export const FAVORITES_LIMIT = 8;

// A stable 32-hex cache key for a cover in the owner's own storage (the image route only
// needs it to change when the cover does).
function coverVersion(text) {
  let out = '';
  for (let seed = 0; seed < 4; seed += 1) {
    let hash = 0x811c9dc5 ^ seed;
    for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193) >>> 0;
    out += hash.toString(16).padStart(8, '0');
  }
  return out;
}

function asProfileBook(row) {
  const external = !row.cover_path && /^https:\/\//.test(row.cover_url || '') && !/\/storage\/v1\//.test(row.cover_url) ? row.cover_url : null;
  return { id: row.id, title: row.title, author: row.author, cover_url: external, cover_revision: row.cover_path ? coverVersion(row.cover_path + (row.updated_at || '')) : null };
}

// Banners are scaled down and re-encoded in the browser so uploads stay small.
async function bannerBlob(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  canvas.width = 0; canvas.height = 0;
  if (!blob) throw new Error('encode failed');
  return blob;
}

export function ProfileEditor({ profile, language }) {
  const t = useMemo(() => createTranslator(language), [language]);
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(PROFILE_EDIT_EVENT, show);
    return () => window.removeEventListener(PROFILE_EDIT_EVENT, show);
  }, []);
  return (
    <>
      <button type="button" className="soft-button profile-edit-button" onClick={() => setOpen(true)}>{t('profileEdit')}</button>
      {open && createPortal(<ProfileEditorDialog profile={profile} supabase={supabase} t={t} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); router.refresh(); }} />, document.body)}
    </>
  );
}

function ProfileEditorDialog({ profile, supabase, t, onClose, onSaved }) {
  const initial = useMemo(() => ({ bio: profile.bio || '', favorites: profile.favorites || [], isPublic: Boolean(profile.public) }), [profile]);
  const [bio, setBio] = useState(initial.bio);
  const [favorites, setFavorites] = useState(initial.favorites);
  const [isPublic, setIsPublic] = useState(initial.isPublic);
  const [banner, setBanner] = useState({ file: null, preview: '', removed: false });
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const dialog = useRef(null);
  const dirty = bio !== initial.bio || isPublic !== initial.isPublic || banner.file || banner.removed || favorites.map((book) => book.id).join() !== initial.favorites.map((book) => book.id).join();
  const currentBanner = banner.preview || (!banner.removed && profile.bannerRevision ? profileImageUrl({ owner: profile.userId, kind: 'banner', version: profile.bannerRevision }) : '');

  useEffect(() => lockBodyScroll(), []);
  useEffect(() => () => { if (banner.preview) URL.revokeObjectURL(banner.preview); }, [banner.preview]);
  useEffect(() => {
    function onKey(event) { if (event.key === 'Escape') { event.preventDefault(); requestClose(); } }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Your own books for the favourites picker, searched in the database (titles and authors).
  useEffect(() => {
    const term = query.trim();
    if (!term || !supabase) { setResults([]); return undefined; }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      // PostgREST filter syntax reserves these characters; they rarely matter in a title search.
      const like = `%${term.replace(/[\\%_,().*:"]/g, ' ').trim()}%`;
      const { data } = await supabase.from('books').select('id,title,author,cover_url,cover_path,updated_at')
        .eq('user_id', profile.userId).neq('status', 'suggested').or(`title.ilike.${like},author.ilike.${like}`).order('title').limit(6);
      if (!cancelled) setResults((data || []).map(asProfileBook));
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, supabase, profile.userId]);

  function requestClose() { if (saving) return; if (dirty) setConfirmClose(true); else onClose(); }

  const [adjustingBanner, setAdjustingBanner] = useState(null);
  function pickBanner(file) {
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError(t('chooseImageFile')); return; }
    setAdjustingBanner(file);
  }

  async function save() {
    if (!dirty || saving || !supabase) return;
    setSaving(true); setError('');
    try {
      const update = { bio: bio.trim().slice(0, 280), favorite_book_ids: favorites.map((book) => book.id), profile_public: isPublic };
      let uploaded = '';
      if (banner.file) {
        uploaded = `${profile.userId}/banner-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('avatars').upload(uploaded, await bannerBlob(banner.file), { contentType: 'image/jpeg', upsert: false });
        if (uploadError) throw uploadError;
        update.banner_path = uploaded;
      } else if (banner.removed) update.banner_path = '';
      const { data: before } = await supabase.from('profiles').select('banner_path').eq('user_id', profile.userId).maybeSingle();
      const { error: saveError } = await supabase.from('profiles').update(update).eq('user_id', profile.userId);
      if (saveError) {
        if (uploaded) await supabase.storage.from('avatars').remove([uploaded]);
        throw saveError;
      }
      // The old banner file goes once the new choice is saved (best effort).
      if ('banner_path' in update && before?.banner_path && before.banner_path !== update.banner_path) await supabase.storage.from('avatars').remove([before.banner_path]);
      onSaved();
    } catch {
      setError(t('profileSaveFailed'));
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop profile-editor-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}>
      <section ref={dialog} className="profile-modal profile-editor glass" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
        <div className="modal-header editor-header">
          <h2 id="profile-editor-title">{t('profileEdit')}</h2>
          <button type="button" className="icon-button soft" onClick={requestClose} aria-label={t('close')}><X size={18} /></button>
        </div>
        <div className="profile-edit-section profile-page-settings">
          <div className="profile-banner-field">
            <span className="profile-field-label">{t('profileBanner')}</span>
            <div className="profile-banner-preview" style={currentBanner ? { backgroundImage: `url("${currentBanner}")` } : undefined}>{!currentBanner && <small>{t('profileBannerEmpty')}</small>}</div>
            <div className="profile-banner-actions">
              <label className="soft-button"><ImagePlus size={16} />{t(currentBanner ? 'profileBannerChange' : 'profileBannerAdd')}<input type="file" accept="image/*" onChange={(event) => { pickBanner(event.target.files?.[0]); event.target.value = ''; }} /></label>
              {adjustingBanner && (
                <ImageAdjuster
                  file={adjustingBanner}
                  shape="banner"
                  aspect={3}
                  outputWidth={1800}
                  title={t('adjustBannerTitle')}
                  onCancel={() => setAdjustingBanner(null)}
                  onDone={(adjusted) => { setAdjustingBanner(null); setBanner({ file: adjusted, preview: URL.createObjectURL(adjusted), removed: false }); }}
                  t={t}
                />
              )}
              {currentBanner && <button type="button" className="soft-button detail-delete" onClick={() => setBanner({ file: null, preview: '', removed: true })}><Trash2 size={16} />{t('profileBannerRemove')}</button>}
            </div>
          </div>
          <label className="profile-bio-field">
            <span>{t('profileBio')} <small>{bio.length}/280</small></span>
            <textarea rows="3" maxLength="280" value={bio} placeholder={t('profileBioPlaceholder')} onChange={(event) => setBio(event.target.value)} />
          </label>
          <div className="profile-favorites-field">
            <span className="profile-field-label">{t('profileFavorites')}</span>
            <small>{t('profileFavoritesHint')}</small>
            <ol className="profile-favorite-slots">
              {Array.from({ length: FAVORITES_LIMIT }, (_, index) => index).map((index) => {
                const book = favorites[index];
                return <li key={book?.id || `empty-${index}`} className={book ? '' : 'empty'}>{book ? <><ProfileCover book={book} owner={profile.userId} /><button type="button" className="icon-button soft profile-favorite-remove" aria-label={t('profileRemoveFavorite', { title: book.title })} onClick={() => setFavorites((current) => current.filter((item) => item.id !== book.id))}><X size={14} /></button></> : <span>{index + 1}</span>}</li>;
              })}
            </ol>
            {favorites.length < FAVORITES_LIMIT ? <>
              <span className="profile-favorite-search search-filter"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('profileFavoritesSearch')} aria-label={t('profileFavoritesSearch')} /></span>
              {results.length > 0 && <ul className="profile-favorite-results">{results.filter((book) => !favorites.some((item) => item.id === book.id)).map((book) => <li key={book.id}><button type="button" onClick={() => { setFavorites((current) => [...current, book].slice(0, FAVORITES_LIMIT)); setQuery(''); }}><ProfileCover book={book} owner={profile.userId} /><span><strong>{book.title}</strong><small>{book.author}</small></span></button></li>)}</ul>}
            </> : <small>{t('profileFavoritesFull')}</small>}
          </div>
          <fieldset className="profile-visibility">
            <legend>{t('profileVisibility')}</legend>
            <label className={!isPublic ? 'selected' : ''}><input type="radio" name="profile-visibility" checked={!isPublic} onChange={() => setIsPublic(false)} /><Users size={18} /><span><strong>{t('socialFriends')}</strong><small>{t('profileFriendsOnlyHint')}</small></span></label>
            <label className={isPublic ? 'selected' : ''}><input type="radio" name="profile-visibility" checked={isPublic} onChange={() => setIsPublic(true)} /><Globe2 size={18} /><span><strong>{t('profilePublic')}</strong><small>{t('profilePublicHint')}</small></span></label>
          </fieldset>
          <a className="profile-account-link" href="/?open=profile">{t('profileAccountLink')}</a>
          {error && <p className="profile-error" role="alert">{error}</p>}
          <div className="confirm-actions profile-child-actions">
            <button type="button" className="ghost-button" onClick={requestClose}>{t('cancel')}</button>
            <button type="button" className="primary-button" onClick={save} disabled={!dirty || saving}><BusyLabel busy={saving} busyLabel={t('saving')}><Check size={17} /> {t('saveChanges')}</BusyLabel></button>
          </div>
        </div>
      </section>
      {confirmClose && <ConfirmDialog t={t} onClose={() => setConfirmClose(false)} request={{ title: t('discardChanges'), message: t('discardChangesMessage'), confirmLabel: t('discard'), danger: true, onConfirm: onClose }} />}
    </div>
  );
}
