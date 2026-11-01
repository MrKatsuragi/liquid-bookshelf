export const PROFILE_CORE_SELECT = 'username, avatar_path, profile_avatar_id, app_language, onboarding_completed_at, last_seen_release';
export const PROFILE_BASIC_SELECT = 'username, avatar_path, profile_avatar_id';
export const PROFILE_COUNTRY_SELECT = 'country_code, country_initialized_at, language_initialized_at';

export function mergeProfileData(coreProfile, countryProfile) {
  return {
    ...(coreProfile || {}),
    ...(countryProfile || {}),
  };
}

export function normalizeReleaseId(value) {
  return String(value || '').trim().replace(/^v/i, '');
}

export const COUNTRY_PROFILE_COLUMNS = ['country_code', 'country_initialized_at', 'language_initialized_at'];

// The country columns come from a migration that may not be applied to the hosted database yet.
// Postgres reports 42703 (undefined_column) on select, PostgREST reports PGRST204 on write.
export function isMissingCountryColumnError(error) {
  if (!error) return false;
  const text = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
  const mentionsColumn = COUNTRY_PROFILE_COLUMNS.some((column) => text.includes(column));
  if (error.code === '42703' || error.code === 'PGRST204') return mentionsColumn || !text.trim();
  return mentionsColumn && /column|schema cache/.test(text);
}
