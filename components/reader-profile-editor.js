'use client';
// The profile-page part of Settings → Profile & Account: banner, bio, favourite books and who can see the profile.
// The Account window shows these fields under username and picture and saves them with one Save button.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Globe2, ImagePlus, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { profileImageUrl } from '@/lib/profile/view';
import { ImageAdjuster } from '@/components/image-adjuster';
import { ProfileCover } from '@/components/reader-profile';

// Favourite books on a profile; the database allows the same number (profiles_favorites_limit).
export const FAVORITES_LIMIT = 8;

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

// The public banner (.profile-banner) fills the page width and is clamp(150px, 26vw, 280px) tall on
// phones, clamp(180px, 31.2vw, 336px) on computers, so
// its shape depends on the screen. The picker and the preview copy that shape, so the photo is cropped
// the way visitors on this screen size see it.
function publicBannerRatio() {
  const width = window.innerWidth;
  const sidePadding = Math.min(40, Math.max(16, width * 0.03));
  const height = width >= 801 ? Math.min(336, Math.max(180, width * 0.312)) : Math.min(280, Math.max(150, width * 0.26));
  return (width - 2 * sidePadding) / height;
}

function usePublicBannerRatio() {
  const [ratio, setRatio] = useState(2.5);
  useEffect(() => {
    const update = () => setRatio(publicBannerRatio());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return ratio;
}

/**
 * Loads your own profile page details and keeps the edits until they are saved.
 * Returns { ready, dirty, save, reset, bannerField, fields }: the banner and the other fields to show, `save()` resolves to true or false.
 */
export function useProfileDetailsEditor({ username, supabase, t }) {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [bio, setBio] = useState('');
  const [favorites, setFavorites] = useState([]);
  const [isPublic, setIsPublic] = useState(false);
  const [banner, setBanner] = useState({ file: null, preview: '', removed: false });
  const [adjustingBanner, setAdjustingBanner] = useState(null);
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(false);
  const bannerRatio = usePublicBannerRatio();
  const [results, setResults] = useState([]);
  const [searchedFor, setSearchedFor] = useState('');
  const [error, setError] = useState('');

  const applyProfile = useCallback((next) => {
    setProfile(next);
    setBio(next?.bio || '');
    setFavorites(next?.favorites || []);
    setIsPublic(Boolean(next?.public));
    setBanner({ file: null, preview: '', removed: false });
    setError('');
  }, []);

  // reader_profile is the same source the profile page uses, so favourites come with their covers.
  const load = useCallback(async () => {
    if (!supabase || !username) return null;
    const { data } = await supabase.rpc('reader_profile', { handle: username });
    return data?.relation === 'self' ? data : null;
  }, [supabase, username]);
  useEffect(() => {
    let cancelled = false;
    load().then((next) => { if (!cancelled) applyProfile(next); });
    return () => { cancelled = true; };
  }, [load, applyProfile]);
  useEffect(() => () => { if (banner.preview) URL.revokeObjectURL(banner.preview); }, [banner.preview]);

  // Your own books for the favourites picker. The profile library search folds case, accents and
  // Turkish I/İ/ı/i the same way the app's search does (a plain ILIKE missed "ilber" for "İlber").
  useEffect(() => {
    const term = query.trim();
    if (!term || !profile?.username) { setResults([]); return undefined; }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ u: profile.username, q: term.slice(0, 80), sort: 'title' });
      const response = await fetch(`/api/profile/books?${params}`, { credentials: 'same-origin', cache: 'no-store' }).catch(() => null);
      const data = response?.ok ? await response.json().catch(() => null) : null;
      if (!cancelled) { setResults((data?.books || []).slice(0, 6)); setSearchedFor(term); }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, profile?.username]);

  const dirty = Boolean(profile) && (bio !== (profile.bio || '') || isPublic !== Boolean(profile.public) || Boolean(banner.file) || banner.removed
    || favorites.map((book) => book.id).join() !== (profile.favorites || []).map((book) => book.id).join());
  const currentBanner = banner.preview || (!banner.removed && profile?.bannerRevision ? profileImageUrl({ owner: profile.userId, kind: 'banner', version: profile.bannerRevision }) : '');

  async function save() {
    if (!dirty) return true;
    setError('');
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
      applyProfile(await load());
      // A profile page open underneath is rendered on the server; fetch its new banner, bio and favourites.
      router.refresh();
      return true;
    } catch {
      setError(t('profileSaveFailed'));
      return false;
    }
  }

  function pickBanner(file) {
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError(t('chooseImageFile')); return; }
    setAdjustingBanner(file);
  }

  // The banner sits at the top of Profile & Account on its own; the rest comes after picture and username.
  const bannerField = profile && (
    <div className="profile-edit-section profile-page-settings">
      <div className="profile-banner-field">
        <span className="profile-field-label">{t('profileBanner')}</span>
        {/* Change and Remove sit inside the photo, over the same dark fade the public banner has. */}
        <div className={`profile-banner-preview${currentBanner ? ' has-image' : ''}`} style={{ aspectRatio: String(bannerRatio), ...(currentBanner ? { backgroundImage: `url("${currentBanner}")` } : {}) }}>
          {!currentBanner && <small>{t('profileBannerEmpty')}</small>}
          <div className="profile-banner-actions">
            <label title={t(currentBanner ? 'profileBannerChange' : 'profileBannerAdd')}><ImagePlus size={18} /><input aria-label={t(currentBanner ? 'profileBannerChange' : 'profileBannerAdd')} type="file" accept="image/*" onChange={(event) => { pickBanner(event.target.files?.[0]); event.target.value = ''; }} /></label>
            {currentBanner && <button type="button" className="danger" title={t('profileBannerRemove')} aria-label={t('profileBannerRemove')} onClick={() => setBanner({ file: null, preview: '', removed: true })}><Trash2 size={18} /></button>}
          </div>
          {adjustingBanner && (
            <ImageAdjuster
              file={adjustingBanner}
              shape="banner"
              aspect={bannerRatio}
              outputWidth={1800}
              title={t('adjustBannerTitle')}
              onCancel={() => setAdjustingBanner(null)}
              onDone={(adjusted) => { setAdjustingBanner(null); setBanner({ file: adjusted, preview: URL.createObjectURL(adjusted), removed: false }); }}
              t={t}
            />
          )}
        </div>
      </div>
    </div>
  );

  const fields = profile && (
    <div className="profile-edit-section profile-page-settings">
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
            return <li key={book?.id || `empty-${index}`} className={book ? '' : 'empty'}>{book ? <><ProfileCover book={book} owner={profile.userId} /><button type="button" className="icon-button profile-favorite-remove" aria-label={t('profileRemoveFavorite', { title: book.title })} onClick={() => setFavorites((current) => current.filter((item) => item.id !== book.id))}><X size={14} /></button></> : <button type="button" className="profile-favorite-add" onClick={() => { setQuery(''); setPicking(true); }} aria-label={t('profileAddFavorite')} title={t('profileAddFavorite')}><Plus size={20} /></button>}</li>;
          })}
        </ol>
        {favorites.length >= FAVORITES_LIMIT && <small>{t('profileFavoritesFull')}</small>}
      </div>
      <fieldset className="profile-visibility">
        <legend>{t('profileVisibility')}</legend>
        <label className={!isPublic ? 'selected' : ''}><input type="radio" name="profile-visibility" checked={!isPublic} onChange={() => setIsPublic(false)} /><Users size={18} /><span><strong>{t('socialFriends')}</strong><small>{t('profileFriendsOnlyHint')}</small></span></label>
        <label className={isPublic ? 'selected' : ''}><input type="radio" name="profile-visibility" checked={isPublic} onChange={() => setIsPublic(true)} /><Globe2 size={18} /><span><strong>{t('profilePublic')}</strong><small>{t('profilePublicHint')}</small></span></label>
      </fieldset>
      {error && <p className="profile-error" role="alert">{error}</p>}
      {picking && createPortal(
        <div className="confirm-backdrop favorite-picker-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) setPicking(false); }}>
          {/* Escape closes only this pop-up, not the Account window behind it. */}
          <div className="confirm-dialog glass favorite-picker" role="dialog" aria-modal="true" aria-label={t('profileAddFavorite')}
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setPicking(false); } }}>
            <div className="favorite-picker-head">
              <h3>{t('profileAddFavorite')}</h3>
              <button type="button" className="icon-button soft" onClick={() => setPicking(false)} aria-label={t('close')} title={t('close')}><X size={18} /></button>
            </div>
            <span className="search-filter"><Search size={18} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('profileFavoritesSearch')} aria-label={t('profileFavoritesSearch')} /></span>
            {query.trim() && (() => {
              const choices = results.filter((book) => !favorites.some((item) => item.id === book.id));
              return choices.length
                ? <ul className="profile-favorite-results">{choices.map((book) => <li key={book.id}><button type="button" onClick={() => { setFavorites((current) => [...current, book].slice(0, FAVORITES_LIMIT)); setPicking(false); setQuery(''); }}><ProfileCover book={book} owner={profile.userId} /><span><strong>{book.title}</strong><small>{book.author}</small></span></button></li>)}</ul>
                : searchedFor === query.trim() && <p className="favorite-picker-empty">{t('profileNoMatches')}</p>;
            })()}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );

  return { ready: Boolean(profile), dirty, save, reset: () => applyProfile(profile), bannerField, fields };
}
