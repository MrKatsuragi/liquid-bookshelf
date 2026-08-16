import { isbnParts } from './isbn.js';
import { countryDefaultLanguage, normalizeCountryCode } from './country.js';
import { cleanText, detectQueryLanguage, normalizeLanguage, normalizeSearchText, uniqueStrings } from './text.js';

export const SERIES_INTENTS = [
  {
    id: 'saftirik',
    author: 'Jeff Kinney',
    series: 'Diary of a Wimpy Kid',
    publishers: ['Epsilon', 'Baumhaus'],
    aliases: [
      'Saftirik', "Saftirik Greg'in Günlüğü", 'Diary of a Wimpy Kid', 'Gregs Tagebuch',
      'Jeff Kinney Saftirik', 'Jeff Kinney Diary of a Wimpy Kid', 'Jeff Kinney Gregs Tagebuch',
    ],
  },
  {
    id: 'witcher',
    author: 'Andrzej Sapkowski',
    series: 'The Witcher',
    publishers: ['Pegasus', 'Heyne', 'Gollancz'],
    aliases: [
      'The Witcher', 'Wiedźmin', 'Efsuncu', 'Son Dilek', 'The Last Wish', 'Der letzte Wunsch',
      'Andrzej Sapkowski Witcher', 'Andrzej Sapkowski Efsuncu', 'Andrzej Sapkowski Der Hexer',
    ],
  },
  {
    id: 'metro',
    author: 'Dmitry Glukhovsky',
    series: 'Metro',
    publishers: ['Panama', 'Heyne', 'Gollancz'],
    aliases: ['Metro 2033', 'Metro 2034', 'Metro 2035', 'Dmitry Glukhovsky Metro'],
  },
  {
    id: 'assassins-creed',
    series: "Assassin's Creed",
    publishers: ['Epsilon'],
    aliases: ["Assassin's Creed", 'Assassins Creed', "Assassin's Creed Renaissance", 'Assassins Creed Renaissance'],
  },
  {
    id: 'les-miserables',
    author: 'Victor Hugo',
    aliases: ['Les Misérables', 'Les Miserables', 'Sefiller', 'Die Elenden'],
  },
  {
    id: 'crime-and-punishment',
    author: 'Fyodor Dostoevsky',
    aliases: ['Crime and Punishment', 'Suç ve Ceza', 'Suc ve Ceza', 'Schuld und Sühne'],
  },
];

export function findSeriesIntent(value = '') {
  const query = normalizeSearchText(value);
  if (!query) return null;
  return SERIES_INTENTS.find((intent) =>
    intent.aliases.some((alias) => query.includes(normalizeSearchText(alias)) || normalizeSearchText(alias).includes(query)),
  );
}

export function buildSearchContext({
  query = '',
  title = '',
  author = '',
  isbn = '',
  identifier = '',
  identifierType = '',
  providerGroup = 'all',
  mode = 'fast',
  languageFilter = 'all',
  countryCode = '',
  uiLocale = 'en',
  coverOnly = false,
} = {}) {
  const normalizedIdentifier = String(identifier || '').replace(/\D/g, '');
  const baseQuery = cleanText(title || query || normalizedIdentifier);
  const intent = normalizedIdentifier ? null : findSeriesIntent(`${baseQuery} ${author}`);
  const resolvedAuthor = cleanText(author || intent?.author || inferAuthor(baseQuery));
  const isbnData = isbnParts(isbn);
  const normalizedCountry = normalizeCountryCode(countryCode);
  const normalizedLanguageFilter = ['auto', 'tr', 'en', 'de', 'all'].includes(languageFilter) ? languageFilter : 'all';
  const preferredSearchLanguage = normalizedLanguageFilter === 'auto'
    ? (normalizeLanguage(uiLocale) || countryDefaultLanguage(normalizedCountry) || detectQueryLanguage(baseQuery))
    : normalizedLanguageFilter === 'all'
      ? (normalizeLanguage(uiLocale) || countryDefaultLanguage(normalizedCountry))
      : normalizedLanguageFilter;
  const variantCandidates = [
    baseQuery,
    ...(intent?.aliases || []),
    resolvedAuthor ? `${baseQuery} ${resolvedAuthor}` : '',
    resolvedAuthor ? `${resolvedAuthor} ${baseQuery}` : '',
    ...(intent?.aliases || []).map((alias) => resolvedAuthor ? `${alias} ${resolvedAuthor}` : alias),
    ...(intent?.publishers || []).flatMap((publisher) => [
      baseQuery ? `${baseQuery} ${publisher}` : '',
      resolvedAuthor ? `${resolvedAuthor} ${publisher}` : '',
    ]),
  ];
  const localizedAliasQueries = (intent?.aliases || [])
    .filter((alias) => normalizeSearchText(alias) !== normalizeSearchText(baseQuery))
    .map((alias) => resolvedAuthor ? `${alias} ${resolvedAuthor}` : alias);
  const publisherQueries = (intent?.publishers || [])
    .map((publisher) => resolvedAuthor ? `${resolvedAuthor} ${publisher}` : `${baseQuery} ${publisher}`);
  const providerVariantCandidates = [
    baseQuery,
    resolvedAuthor ? `${baseQuery} ${resolvedAuthor}` : '',
    publisherQueries[0],
    ...localizedAliasQueries.slice(0, 2),
    ...publisherQueries.slice(1),
    ...localizedAliasQueries.slice(2),
  ];

  return {
    query: baseQuery,
    title: cleanText(title || baseQuery),
    author: resolvedAuthor,
    isbn: isbnData.valid ? isbnData.normalized : '',
    isbn10: isbnData.isbn10,
    isbn13: isbnData.isbn13,
    identifier: normalizedIdentifier,
    identifierType: normalizedIdentifier ? cleanText(identifierType || 'unknown_numeric') : '',
    providerGroup: ['all', 'books', 'comics'].includes(providerGroup) ? providerGroup : 'all',
    mode: mode === 'deep' ? 'deep' : 'fast',
    languageFilter: normalizedLanguageFilter,
    countryCode: normalizedCountry,
    preferredSearchLanguage,
    uiLocale: ['tr', 'en', 'de'].includes(uiLocale) ? uiLocale : 'en',
    queryLanguage: detectQueryLanguage(baseQuery),
    coverOnly: Boolean(coverOnly),
    intent,
    variants: uniqueStrings(variantCandidates).slice(0, mode === 'deep' ? 20 : 10),
    providerVariants: uniqueStrings(providerVariantCandidates).slice(0, mode === 'deep' ? 12 : 6),
  };
}

export function requestedSeriesPosition(value = '') {
  const match = normalizeSearchText(value).match(/\b(?:book|volume|vol|cilt|kitap|no)?\s*(\d{1,2})\b/);
  const number = Number(match?.[1] || 0);
  return number > 0 && number < 100 ? number : null;
}

export function inferSeriesPosition(value = '') {
  const match = cleanText(value).match(/(?:#|no\.?|cilt|kitap|volume|vol\.?)\s*(\d{1,3})/i);
  return match?.[1] || '';
}

function inferAuthor(value = '') {
  const normalized = normalizeSearchText(value);
  const knownAuthors = [
    'Jeff Kinney', 'Andrzej Sapkowski', 'Dmitry Glukhovsky', 'Victor Hugo',
    'Fyodor Dostoevsky', 'Sabahattin Ali', 'Oğuz Atay', 'José Mauro de Vasconcelos',
  ];
  return knownAuthors.find((candidate) => normalized.includes(normalizeSearchText(candidate))) || '';
}
