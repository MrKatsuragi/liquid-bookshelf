// Small helpers for the library app: theme, book drafts, Supabase errors, export file names and tags.
import { createLocalObjectUrl } from '@/lib/ui/local-object-urls';
import { coverCandidateKey } from '@/lib/book-search/candidates';
import { defaultAvatarOptions } from '@/lib/ui/default-avatars';
import { foldSearchText as normalizeSearchText } from '@/lib/search-fold';

const releaseProfileCutoff = '2026-08-11T00:00:00.000Z';

function normalizeUsernameValue(value) {
  return String(value || '').trim().toLowerCase();
}

export function isValidUsernameValue(value) {
  const normalized = normalizeUsernameValue(value);
  return normalized.length >= 3 && normalized.length <= 32 && /^[\p{L}\p{N}_.-]+$/u.test(normalized);
}

// A typed address with a broken %-escape must not crash the page.
export function safeDecodePath(value = '') {
  try { return decodeURIComponent(value); } catch { return value; }
}

export function pickRandomDefaultAvatarId() {
  return defaultAvatarOptions[Math.floor(Math.random() * defaultAvatarOptions.length)].id;
}

export function normalizeTheme(value) {
  return ['light', 'dark', 'system'].includes(value) ? value : '';
}

export function canUseObjectUrls() {
  return typeof window !== 'undefined' && typeof window.URL?.createObjectURL === 'function';
}

export function createLocalImagePreview(file) {
  if (canUseObjectUrls()) return Promise.resolve(createLocalObjectUrl(file));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Image preview failed.'));
    reader.readAsDataURL(file);
  });
}

export function normalizeBookLanguage(value) {
  const normalized = String(value || '').toLowerCase();
  if (['tr', 'tur', 'turkish', 'turkce', 'türkçe'].includes(normalized)) return 'tr';
  if (['en', 'eng', 'english'].includes(normalized)) return 'en';
  if (['de', 'deu', 'ger', 'german', 'deutsch'].includes(normalized)) return 'de';
  if (normalized === 'other') return 'other';
  return '';
}

export function normalizeBookMediaType(value) {
  const normalized = String(value || '').trim().toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
  return ['book', 'comic', 'graphic_novel', 'manga'].includes(normalized) ? normalized : '';
}

export function isBookLookupReady(detected) {
  if (!detected?.value) return false;
  if (detected.type === 'text') return detected.value.length >= 3;
  if (detected.type === 'unknown_numeric') return detected.value.length >= 6;
  return true;
}

export function localizeBookLanguageLabel(value, t) {
  if (value === 'tr') return t('languageTurkish');
  if (value === 'en') return t('languageEnglish');
  if (value === 'de') return t('languageGerman');
  if (value === 'other') return t('languageOther');
  return '';
}

export function isBookDraftDirty(draft, baseline) {
  return serializeBookDraft(draft) !== serializeBookDraft(baseline);
}

function serializeBookDraft(draft) {
  return JSON.stringify({
    id: draft.id || null,
    title: draft.title || '',
    author: draft.author || '',
    cover_url: draft.cover_url || '',
    cover_path: draft.cover_path || '',
    hasCoverFile: Boolean(draft.coverFile),
    removeCover: Boolean(draft.removeCover),
    language: draft.language || '',
    publisher: draft.publisher || '',
    publication_year: draft.publication_year || '',
    isbn: draft.isbn || '',
    barcode: draft.barcode || '',
    media_type: draft.media_type || '',
    series: draft.series || '',
    issue_number: draft.issue_number || '',
    status: draft.status || 'owned',
    is_read: Boolean(draft.is_read),
    lent_to: draft.lent_to || '',
    tags: [...(draft.tags || [])].sort(),
    tagInput: draft.tagInput || '',
    metadataTags: [...(draft.metadataTags || [])].sort(),
  });
}

export function isMissingColumnError(error, columnName) {
  if (!error) return false;
  const text = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
  return text.includes(String(columnName || '').toLowerCase());
}

export function isMissingBookMetadataColumnError(error) {
  return ['language', 'publisher', 'publication_year', 'isbn'].some((column) => isMissingColumnError(error, column));
}

export function isMissingBookIdentifierColumnError(error) {
  return ['barcode', 'media_type', 'series', 'issue_number'].some((column) => isMissingColumnError(error, column));
}

export function isMissingProfileExperienceColumnError(error) {
  return ['onboarding_completed_at', 'last_seen_release'].some((column) => isMissingColumnError(error, column));
}

export function formatSupabaseProfileSyncError(error, t) {
  if (!error) return t('onboardingNeedsMigration');
  const code = error.code ? `${error.code}: ` : '';
  return `${t('onboardingNeedsMigration')} ${code}${error.message || ''}`.trim();
}

export function isPostReleaseAccount(user) {
  const createdAt = Date.parse(user?.created_at || '');
  const cutoff = Date.parse(releaseProfileCutoff);
  return Number.isFinite(createdAt) && Number.isFinite(cutoff) && createdAt >= cutoff;
}

export function resolveThemePreference(preference, systemDark) {
  return preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
}

const preloadedCoverUrls = new Set();

export function preloadCoverUrl(url = '') {
  if (!url || preloadedCoverUrls.has(url) || typeof window === 'undefined') return;
  preloadedCoverUrls.add(url);
  const image = new window.Image();
  image.decoding = 'async';
  image.src = url;
}

// After a password-reset link: the reader is signed in for the recovery and picks a new password.
// True when the session was opened by a password-reset link (its token's sign-in method is
// "recovery"), so it may only be used to choose a new password.
export function isRecoverySession(session) {
  try {
    const part = String(session?.access_token || '').split('.')[1];
    if (!part) return false;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return (JSON.parse(json).amr || []).some((entry) => entry?.method === 'recovery');
  } catch {
    return false;
  }
}

export function isMetadataTag(name = '') {
  return name.toLowerCase().startsWith('meta:');
}

export function inferMetadataFromTags(metadataTags = []) {
  const knownLanguages = new Set(['Turkish', 'English']);
  const year = metadataTags.find((tag) => /^\d{4}$/.test(tag)) || '';
  const language = metadataTags.find((tag) => knownLanguages.has(tag)) || '';
  const isbn = metadataTags.find((tag) => /^(97[89][-\dXx ]{10,}|[\dXx -]{10,17})$/.test(tag)) || '';
  const categoryPattern = /^(Fiction|Novel|Literature|Classic|Fantasy|Science Fiction|Dystopian|Romance|Mystery|Thriller|History|Biography|Poetry|Drama|Horror|Young Adult|Children|Comics|Graphic Novel|Turkish Literature)$/i;
  const publisher = metadataTags.find((tag) => tag !== year && tag !== language && tag !== isbn && !categoryPattern.test(tag)) || '';
  return { language, publisher, year, isbn };
}

export function coverPickerCandidates(candidates = []) {
  const keyed = new Map();
  candidates.forEach((candidate) => {
    const coverUrl = candidate.displayCover || candidate.cover_url || '';
    const key = coverCandidateKey(coverUrl, candidate);
    if (!coverUrl || keyed.has(key)) return;
    keyed.set(key, { ...candidate, cover_url: coverUrl, displayCover: coverUrl });
  });

  return [...keyed.values()];
}

export function sanitizeFilenamePart(value = '') {
  return String(value)
    .normalize('NFKD')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 80);
}

export function formatExportTimestamp(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-') + `-${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

export function normalizeTagList(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(',');
  const seen = new Set();
  return list
    .map((tag) => tag.trim())
    .filter((tag) => {
      if (!tag) return false;
      const key = normalizeSearchText(tag);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
