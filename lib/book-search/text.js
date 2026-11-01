const languageAliases = new Map([
  ['tr', 'tr'], ['tur', 'tr'], ['turkish', 'tr'], ['turkce', 'tr'],
  ['en', 'en'], ['eng', 'en'], ['english', 'en'],
  ['de', 'de'], ['deu', 'de'], ['ger', 'de'], ['german', 'de'], ['deutsch', 'de'],
]);

export function cleanText(value = '') {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#0*39;|&apos;|&rsquo;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSearchText(value = '') {
  return cleanText(value)
    .replace(/ß/g, 'ss')
    .replace(/ẞ/g, 'ss')
    .replace(/[ıİ]/g, 'i')
    .replace(/[đĐ]/g, 'd')
    .replace(/[łŁ]/g, 'l')
    .replace(/['’`´]/g, '')
    .toLocaleLowerCase('en')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countryFromIsbn(isbn = '') {
  const normalized = String(isbn || '').replace(/[^0-9X]/gi, '');
  if (/^(?:978|979)(?:605|625|975|9944)/.test(normalized)) return 'TR';
  if (/^(?:978|979)3/.test(normalized)) return 'DE';
  if (/^(?:978|979)0/.test(normalized)) return 'GB';
  if (/^(?:978|979)1/.test(normalized)) return 'US';
  return '';
}

export function normalizeLanguage(value = '') {
  const normalized = normalizeSearchText(Array.isArray(value) ? value[0] : value);
  return languageAliases.get(normalized) || '';
}

export function inferEditionLanguage({ language = '', title = '', publisher = '', isbn = '' } = {}) {
  const explicit = normalizeLanguage(language);
  if (explicit) return explicit;

  const visibleText = `${cleanText(title)} ${cleanText(publisher)}`;
  const searchableText = normalizeSearchText(visibleText);
  const normalizedIsbn = String(isbn || '').replace(/[^0-9X]/gi, '');

  // Script-specific letters are strong evidence even when a provider omits its language field.
  if (/[çğışÇĞİŞ]/u.test(visibleText)) return 'tr';
  if (/[ßẞ]/u.test(visibleText)) return 'de';

  // Turkish registration groups plus localized edition wording identify a Turkish edition.
  const turkishRegistrationGroup = /^(?:978|979)(?:605|625|975|9944)/.test(normalizedIsbn);
  const turkishEditionText = /\b(saftirik|gunlugu|kurallari|yayinlari|yayinevi|kitap|sefiller|suc ve ceza)\b/.test(searchableText);
  if (turkishRegistrationGroup && (turkishEditionText || cleanText(publisher))) return 'tr';

  const germanRegistrationGroup = /^(?:978|979)3/.test(normalizedIsbn);
  const germanEditionText = /\b(der|die|das|und|tagebuch|hexer|wunsch|schuld|suhne|elenden|verlag)\b/.test(searchableText);
  if (germanRegistrationGroup && germanEditionText) return 'de';

  const englishRegistrationGroup = /^(?:978|979)[01]/.test(normalizedIsbn);
  const englishEditionText = /\b(the|and|of|diary|book|rules|wish|witcher|crime|punishment|novel)\b/.test(searchableText);
  if (englishRegistrationGroup && englishEditionText) return 'en';

  return '';
}

export function languageLabel(language = '') {
  return { tr: 'Turkish', en: 'English', de: 'German' }[normalizeLanguage(language)] || '';
}

export function detectQueryLanguage(value = '') {
  const text = String(value || '');
  const normalized = normalizeSearchText(text);
  if (/[çğıöşüÇĞİÖŞÜ]/u.test(text) || /\b(saftirik|suc|ceza|sefiller|kurk|seker|gunlugu|yayin)\b/.test(normalized)) return 'tr';
  if (/[äöüßÄÖÜẞ]/u.test(text) || /\b(gregs|tagebuch|schuld|suhne|elenden|hexer|verlag)\b/.test(normalized)) return 'de';
  if (/\b(the|and|diary|crime|punishment|book|novel)\b/.test(normalized)) return 'en';
  return '';
}

export function normalizedTokens(value = '') {
  return normalizeSearchText(value).split(' ').filter((token) => token.length > 1);
}

export function tokenSimilarity(left = '', right = '') {
  const leftTokens = new Set(normalizedTokens(left));
  const rightTokens = new Set(normalizedTokens(right));
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;
  const intersection = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return union ? intersection / union : 0;
}

export function yearFromDate(value = '') {
  return String(value || '').match(/\b(1[5-9]\d{2}|20\d{2}|2100)\b/)?.[1] || '';
}

export function uniqueStrings(values = []) {
  const seen = new Set();
  return values.filter(Boolean).filter((value) => {
    const key = normalizeSearchText(value) || cleanText(value).normalize('NFKC').toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function safeCoverUrl(value = '') {
  if (!value) return '';
  try {
    const url = new URL(String(value).replace(/^http:/, 'https:'));
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : '';
  } catch {
    return '';
  }
}
