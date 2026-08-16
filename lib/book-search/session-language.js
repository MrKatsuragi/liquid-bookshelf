export const SEARCH_LANGUAGE_VALUES = ['auto', 'tr', 'en', 'de', 'all'];

export function normalizeSearchLanguage(value) {
  return SEARCH_LANGUAGE_VALUES.includes(value) ? value : 'all';
}
