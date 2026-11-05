// Turns any error into one short, plain message key for readers. Raw messages from Supabase
// or the browser ("JWT expired", "violates row-level security policy", "Failed to fetch")
// are never shown; the key names what happened and what to do, in a few words.
export function friendlyErrorKey(error, fallbackKey = 'errorGeneric') {
  const status = Number(error?.status || error?.statusCode || 0);
  const text = `${error?.name || ''} ${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  if ((typeof navigator !== 'undefined' && navigator.onLine === false) || status === 0 && /fetch|network|load failed|offline/.test(text) || /failed to fetch|networkerror|load failed|network request failed/.test(text)) return 'errorOffline';
  if (status === 429 || /rate limit|too many/.test(text)) return 'errorBusy';
  if (status === 401 || /jwt|session|not authenticated|refresh token/.test(text)) return 'errorSignedOut';
  if (status === 403 || /row-level security|permission denied|not allowed|42501/.test(text)) return 'errorNotAllowed';
  if (/storage|quota|payload too large|413/.test(text) || status === 413) return 'errorTooBig';
  return fallbackKey;
}
