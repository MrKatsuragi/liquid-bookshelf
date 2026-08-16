import { detectIdentifier } from './identifier.js';

export function buildBookSearchRequest(input, {
  mode = 'fast',
  language = 'all',
  country = '',
  locale = 'en',
  resultType = 'all',
} = {}) {
  const detected = detectIdentifier(input);
  const params = new URLSearchParams({
    mode: mode === 'deep' ? 'deep' : 'fast',
    language: ['auto', 'tr', 'en', 'de', 'all'].includes(language) ? language : 'all',
    locale: ['tr', 'en', 'de'].includes(locale) ? locale : 'en',
    country: String(country || '').toUpperCase(),
  });
  if (['books', 'comics'].includes(resultType)) params.set('resultType', resultType);

  if (detected.lookup === 'isbn') {
    params.set('isbn', detected.value);
  } else if (detected.lookup === 'comic' || detected.lookup === 'identifier') {
    params.set('identifier', detected.value);
    params.set('identifierType', detected.type);
  } else {
    params.set('q', detected.value);
  }

  return { detected, params };
}
