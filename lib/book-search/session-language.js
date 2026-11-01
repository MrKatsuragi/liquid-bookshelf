export const SEARCH_LANGUAGE_VALUES = ['all', 'tr', 'en', 'de'];

export function normalizeSearchLanguage(value) {
  return SEARCH_LANGUAGE_VALUES.includes(value) ? value : 'all';
}
