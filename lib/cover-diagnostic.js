export const COVER_FAILURE_CODES = Object.freeze({
  NO_STORED_COVER: 'NO_STORED_COVER',
  NO_PROVIDER_COVER: 'NO_PROVIDER_COVER',
  COVER_LOST_BEFORE_SAVE: 'COVER_LOST_BEFORE_SAVE',
  EMPTY_COVER_FIELD: 'EMPTY_COVER_FIELD',
  INVALID_URL: 'INVALID_URL',
  REMOTE_404: 'REMOTE_404',
  REMOTE_403: 'REMOTE_403',
  REMOTE_429: 'REMOTE_429',
  REMOTE_REDIRECT: 'REMOTE_REDIRECT',
  REMOTE_NON_IMAGE: 'REMOTE_NON_IMAGE',
  REMOTE_REQUEST_FAILED: 'REMOTE_REQUEST_FAILED',
  GOOGLE_COVER_AVAILABLE_NOT_MERGED: 'GOOGLE_COVER_AVAILABLE_NOT_MERGED',
  OPENLIBRARY_COVER_AVAILABLE_NOT_MERGED: 'OPENLIBRARY_COVER_AVAILABLE_NOT_MERGED',
  STORAGE_SIGNED_URL_MISSING: 'STORAGE_SIGNED_URL_MISSING',
  NEXT_IMAGE_REJECTED: 'NEXT_IMAGE_REJECTED',
  CACHE_STALE: 'CACHE_STALE',
  SAVE_PATH_LOST_COVER: 'SAVE_PATH_LOST_COVER',
  READ_PATH_LOST_COVER: 'READ_PATH_LOST_COVER',
  RENDER_PATH_FAILURE: 'RENDER_PATH_FAILURE',
  UNKNOWN: 'UNKNOWN',
});

export function isAbsoluteCoverUrl(value = '') {
  try {
    const url = new URL(String(value).trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function coverHost(value = '') {
  if (!isAbsoluteCoverUrl(value)) return '';
  try {
    return new URL(value).hostname;
  } catch {
    return '';
  }
}

export function redactCoverUrl(value = '') {
  if (!isAbsoluteCoverUrl(value)) return '';
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '';
  }
}

export function classifyCoverFailure({ book = {}, probe = null, google = null, openLibrary = null } = {}) {
  const hasCoverPath = Boolean(String(book.cover_path || '').trim());
  const hasCoverUrl = Boolean(String(book.cover_url || '').trim());
  if (hasCoverPath && !hasCoverUrl) return COVER_FAILURE_CODES.STORAGE_SIGNED_URL_MISSING;
  if (!hasCoverPath && !hasCoverUrl) {
    if (google?.coverAvailable) return COVER_FAILURE_CODES.GOOGLE_COVER_AVAILABLE_NOT_MERGED;
    if (openLibrary?.coverAvailable) return COVER_FAILURE_CODES.OPENLIBRARY_COVER_AVAILABLE_NOT_MERGED;
    return COVER_FAILURE_CODES.NO_STORED_COVER;
  }
  if (!isAbsoluteCoverUrl(book.cover_url)) return COVER_FAILURE_CODES.INVALID_URL;
  if (!probe) return COVER_FAILURE_CODES.UNKNOWN;
  if (probe.status === 404) return COVER_FAILURE_CODES.REMOTE_404;
  if (probe.status === 403) return COVER_FAILURE_CODES.REMOTE_403;
  if (probe.status === 429) return COVER_FAILURE_CODES.REMOTE_429;
  if (probe.redirected) return COVER_FAILURE_CODES.REMOTE_REDIRECT;
  if (probe.status >= 200 && probe.status < 300 && !probe.isImage) return COVER_FAILURE_CODES.REMOTE_NON_IMAGE;
  if (probe.requestFailed) return COVER_FAILURE_CODES.REMOTE_REQUEST_FAILED;
  if (probe.status >= 200 && probe.status < 300 && probe.isImage) return 'WORKING';
  return COVER_FAILURE_CODES.UNKNOWN;
}

export function summarizeCoverDiagnostics(entries = []) {
  const counts = {};
  for (const entry of entries) {
    const code = entry.failureCode || COVER_FAILURE_CODES.UNKNOWN;
    counts[code] = (counts[code] || 0) + 1;
  }
  return { total: entries.length, working: counts.WORKING || 0, missing: entries.length - (counts.WORKING || 0), byFailureCode: counts };
}
