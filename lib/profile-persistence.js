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
