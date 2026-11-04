import { inferMediaType, volumeFromTitle } from './media-type.js';
import { isbnParts } from './isbn.js';
import {
  cleanText,
  countryFromIsbn,
  inferEditionLanguage,
  languageLabel,
  normalizeLanguage,
  normalizeSearchText,
  safeCoverUrl,
  tokenSimilarity,
  uniqueStrings,
  yearFromDate,
} from './text.js';
import { inferSeriesPosition, requestedSeriesPosition } from './query.js';

const sourceAuthority = {
  'DNB SRU': 90,
  'Open Library Edition': 84,
  'Google Books': 70,
  ISBNdb: 78,
  'WorldCat/OCLC': 76,
  'Open Library Work': 56,
};

const providerPriority = {
  'DNB SRU': 0,
  'Open Library Edition': 1,
  'Open Library Work': 1,
  'Google Books': 2,
};

export function normalizeCandidate(input = {}) {
  const title = cleanText(input.title || '');
  if (!title) return null;

  const authors = uniqueStrings(
    Array.isArray(input.authors) ? input.authors.map(cleanText) : [cleanText(input.author || '')],
  );
  const isbn = isbnParts(input.isbn13 || input.isbn10 || input.isbn || '');
  const language = inferEditionLanguage({
    language: input.language,
    title,
    publisher: input.publisher,
    isbn: isbn.isbn13 || isbn.isbn10,
  });
  const publicationYear = yearFromDate(input.publicationYear || input.publishedDate || input.year);
  const source = cleanText(input.source || 'Unknown provider');
  const sources = uniqueStrings([...(input.sources || []), source]);
  const coverCandidates = normalizeCoverCandidates(input);
  const coverUrls = {
    small: safeCoverUrl(input.coverUrls?.small || coverCandidates.find((cover) => cover.size === 'small')?.url || ''),
    medium: safeCoverUrl(input.coverUrls?.medium || coverCandidates.find((cover) => cover.size === 'medium')?.url || ''),
    large: safeCoverUrl(input.coverUrls?.large || coverCandidates.find((cover) => cover.size === 'large')?.url || ''),
  };
  const coverUrl = coverUrls.large || coverUrls.medium || coverUrls.small || coverCandidates[0]?.url || '';
  const localizedTitles = { ...(input.localizedTitles || {}) };
  if (language && !localizedTitles[language]) localizedTitles[language] = title;
  const titleVolume = volumeFromTitle(title);
  const mediaType = normalizeMediaType(input.mediaType, {
    title,
    subtitle: input.subtitle,
    publisher: input.publisher,
    series: input.series,
    // Open Library subjects describe the whole work (every edition and adaptation), so
    // only edition-level categories count as evidence of the format.
    categories: input.categoriesFromWork ? [] : input.categories,
    issueNumber: input.issueNumber,
  });
  // Comics and manga are shelved by series and volume; fill both from the title when the catalogue has none.
  const volumeFields = mediaType !== 'book' ? titleVolume : { series: '', volume: '' };

  return {
    id: String(input.id || `${source}:${input.sourceIds?.googleBooks || input.sourceIds?.openLibraryEdition || input.sourceIds?.dnb || normalizeSearchText(title)}`),
    workKey: input.workKey || '',
    title,
    subtitle: cleanText(input.subtitle || ''),
    originalTitle: cleanText(input.originalTitle || ''),
    localizedTitles,
    authors,
    author: authors.join(', '),
    series: cleanText(input.series || volumeFields.series),
    seriesPosition: input.seriesPosition || inferSeriesPosition(`${title} ${input.subtitle || ''}`),
    issueNumber: cleanText(input.issueNumber || volumeFields.volume),
    language,
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    isbn: isbn.isbn13 || isbn.isbn10,
    barcode: cleanIdentifier(input.barcode),
    mediaType,
    publisher: cleanText(input.publisher || ''),
    publishedDate: cleanText(input.publishedDate || ''),
    publicationYear,
    year: publicationYear,
    description: cleanText(input.description || ''),
    pageCount: Number.isFinite(Number(input.pageCount)) ? Number(input.pageCount) : null,
    categories: uniqueStrings(input.categories || []),
    coverUrl,
    coverUrls,
    coverCandidates,
    sourceIds: { ...(input.sourceIds || {}) },
    source,
    sources,
    providerPriority: Number.isFinite(Number(input.providerPriority))
      ? Number(input.providerPriority)
      : providerPriority[source] ?? 3,
    providerRank: Number(input.providerRank || 0),
    confidence: Number(input.confidence || 0),
    popularitySignals: normalizePopularitySignals(input.popularitySignals),
    countryCodes: uniqueStrings([
      ...(Array.isArray(input.countryCodes) ? input.countryCodes : [input.countryCodes]),
      input.countryCode,
      countryFromIsbn(isbn.isbn13 || isbn.isbn10),
    ]),
  };
}

export function mergeCandidates(candidates = [], context = {}) {
  const groups = new Map();
  candidates
    .map(normalizeCandidate)
    .filter(Boolean)
    .sort(compareMergeCandidates)
    .forEach((candidate) => {
    const key = editionKey(candidate);
    const exactExisting = groups.get(key);
    if (exactExisting) {
      groups.set(key, mergeCandidatePair(exactExisting, candidate, context));
      return;
    }
    const fallbackKey = [...groups.entries()]
      .find(([, existing]) => canMergeWithoutIsbn(existing, candidate))?.[0];
    if (fallbackKey) {
      groups.set(fallbackKey, mergeCandidatePair(groups.get(fallbackKey), candidate, context));
      return;
    }
    groups.set(key, candidate);
  });
  return [...groups.values()]
    .map((candidate) => {
      const merged = {
        ...candidate,
        workKey: candidate.workKey || deriveWorkKey(candidate, context),
      };
      if (shouldBackfillIntentAuthor(merged, context)) {
        merged.authors = [context.intent.author];
        merged.author = context.intent.author;
      }
      return merged;
    })
    .sort(compareMergeCandidates);
}

export function mergeCandidatePair(left, right, context = {}) {
  const leftAuthority = candidateAuthority(left);
  const rightAuthority = candidateAuthority(right);
  const [primary, secondary] = rightAuthority > leftAuthority ? [right, left] : [left, right];
  const primaryLanguage = normalizeLanguage(primary.language);
  const secondaryLanguage = normalizeLanguage(secondary.language);
  const titleSource = chooseTitleSource(primary, secondary, context);
  const isbn = isbnParts(primary.isbn13 || secondary.isbn13 || primary.isbn10 || secondary.isbn10);
  const coverSource = chooseCoverSource(primary, secondary);
  const language = normalizeLanguage(titleSource.language || primaryLanguage || secondaryLanguage);
  const localizedTitles = {
    ...(secondary.localizedTitles || {}),
    ...(primary.localizedTitles || {}),
  };
  if (primaryLanguage) localizedTitles[primaryLanguage] = primary.title;
  if (secondaryLanguage) localizedTitles[secondaryLanguage] ||= secondary.title;

  return {
    ...secondary,
    ...primary,
    title: titleSource.title,
    subtitle: titleSource.subtitle || primary.subtitle || secondary.subtitle,
    originalTitle: primary.originalTitle || secondary.originalTitle,
    localizedTitles,
    authors: primary.authors?.length ? primary.authors : secondary.authors,
    author: (primary.authors?.length ? primary.authors : secondary.authors || []).join(', '),
    language,
    isbn10: isbn.isbn10,
    isbn13: isbn.isbn13,
    isbn: isbn.isbn13 || isbn.isbn10,
    publisher: primary.publisher || secondary.publisher,
    publishedDate: primary.publishedDate || secondary.publishedDate,
    publicationYear: primary.publicationYear || secondary.publicationYear,
    year: primary.publicationYear || secondary.publicationYear,
    description: primary.description || secondary.description,
    pageCount: primary.pageCount || secondary.pageCount,
    categories: uniqueStrings([...(primary.categories || []), ...(secondary.categories || [])]),
    series: primary.series || secondary.series,
    seriesPosition: primary.seriesPosition || secondary.seriesPosition,
    issueNumber: primary.issueNumber || secondary.issueNumber,
    barcode: primary.barcode || secondary.barcode,
    mediaType: chooseMediaType(primary.mediaType, secondary.mediaType),
    coverUrl: coverSource.coverUrl,
    coverUrls: mergeCoverUrls(primary.coverUrls, secondary.coverUrls),
    coverCandidates: mergeCoverCandidates(primary, secondary),
    sourceIds: { ...(secondary.sourceIds || {}), ...(primary.sourceIds || {}) },
    sources: uniqueStrings([...(left.sources || [left.source]), ...(right.sources || [right.source])]),
    providerPriority: Math.min(left.providerPriority ?? 3, right.providerPriority ?? 3),
    providerRank: Math.min(left.providerRank || 0, right.providerRank || 0),
    confidence: Math.max(left.confidence || 0, right.confidence || 0),
    popularitySignals: mergePopularitySignals(left.popularitySignals, right.popularitySignals),
    countryCodes: uniqueStrings([...(left.countryCodes || []), ...(right.countryCodes || [])]),
  };
}

export function rankCandidates(candidates = [], context = {}) {
  return candidates
    .map((candidate) => ({
      ...candidate,
      relevanceBucket: relevanceBucket(candidate, context),
      popularityScore: popularityScore(candidate),
      score: scoreCandidate(candidate, context),
    }))
    .sort((left, right) => compareRankedCandidates(left, right, context));
}

export function relevanceBucket(candidate, context = {}) {
  const query = normalizeSearchText(context.title || context.query || '');
  const title = normalizeSearchText(candidate.title);
  const author = normalizeSearchText(candidate.author);
  const wantedAuthor = normalizeSearchText(context.author || context.intent?.author || '');
  const aliases = uniqueStrings([context.title, context.query, ...(context.intent?.aliases || [])])
    .map(normalizeSearchText)
    .filter(Boolean);
  const aliasExact = aliases.some((alias) => title === alias || title.startsWith(`${alias} `));
  const titleSimilarity = tokenSimilarity(query, title);
  const authorMatch = wantedAuthor && (author === wantedAuthor || author.includes(wantedAuthor) || wantedAuthor.includes(author));
  if (title && query && (title === query || aliasExact) && (!wantedAuthor || authorMatch)) {
    return isAmbiguousExactTitle(candidate, query) ? 2 : 4;
  }
  if ((titleSimilarity >= 0.34 || aliasExact) && (!wantedAuthor || authorMatch || !author)) return 3;
  if (titleSimilarity >= 0.12 || authorMatch || (context.intent?.series && normalizeSearchText(`${candidate.series} ${candidate.title}`).includes(normalizeSearchText(context.intent.series)))) return 2;
  return 1;
}

export function popularityScore(candidate = {}) {
  const signals = candidate.popularitySignals || {};
  const values = [signals.editionCount, signals.ratingsCount, signals.readingLogCount, signals.libraryHoldings]
    .map((value) => Number(value || 0))
    .filter((value) => value > 0);
  if (values.length === 0) return 0;
  return Math.round(values.reduce((total, value) => total + Math.log1p(value), 0) * 100) / 100;
}

function languagePreferenceScore(candidate, context) {
  const language = normalizeLanguage(candidate.language);
  if (context.languageFilter !== 'all') return language === context.languageFilter ? 3 : 0;
  return language && language === context.preferredSearchLanguage ? 1 : 0;
}

function countryPreferenceScore(candidate, context) {
  if (!context.countryCode) return 0;
  return (candidate.countryCodes || []).includes(context.countryCode) ? 2 : 0;
}

export function scoreCandidate(candidate, context = {}) {
  const query = normalizeSearchText(context.title || context.query || '');
  const title = normalizeSearchText(candidate.title);
  const author = normalizeSearchText(candidate.author);
  const wantedAuthor = normalizeSearchText(context.author || context.intent?.author || '');
  const aliases = uniqueStrings([context.title, context.query, ...(context.intent?.aliases || [])]);
  const requestedPosition = requestedSeriesPosition(context.query);
  const language = normalizeLanguage(candidate.language);
  let score = Math.max(0, 10 - (candidate.providerRank || 0) * 0.04);

  // Title and author intent dominate provider ordering.
  if (title === query) score += isAmbiguousExactTitle(candidate, query) ? 28 : 110;
  else if (query && title.startsWith(query)) score += 82;
  else if (query && title.includes(query)) score += 58;
  else score += Math.round(tokenSimilarity(query, title) * 50);

  const aliasMatch = Math.max(0, ...aliases.map((alias) => tokenSimilarity(alias, candidate.title)));
  score += Math.round(aliasMatch * 48);
  if (wantedAuthor) {
    if (author === wantedAuthor) score += 72;
    else if (author && (author.includes(wantedAuthor) || wantedAuthor.includes(author))) score += 58;
    else if (!author) score -= 18;
    else score -= 90;
  }

  if (context.intent?.series && normalizeSearchText(`${candidate.series} ${candidate.title}`).includes(normalizeSearchText(context.intent.series))) score += 30;
  if (requestedPosition && String(candidate.seriesPosition) === String(requestedPosition)) score += 16;
  if (context.languageFilter !== 'all' && language === context.languageFilter) score += 28;
  if (context.languageFilter === 'all' && language === context.preferredSearchLanguage) score += 16;
  if (language === context.queryLanguage) score += 12;
  if (candidate.isbn13) score += 16;
  else if (candidate.isbn10) score += 10;
  if (candidate.coverUrl) score += context.coverOnly ? 28 : 10;
  if (candidate.publisher) score += 7;
  if (candidate.publicationYear) score += 5;
  if (candidate.series) score += 5;
  if (candidate.description) score += 2;
  score += Math.min(12, metadataCompleteness(candidate));
  score += metadataQualityScore(candidate);
  score += Math.min(8, candidate.confidence || 0);
  score += Math.max(0, 2 - (candidate.providerPriority ?? 3)) * 1.5;

  if (context.isbn && candidate.isbn === context.isbn) score += 180;
  if (context.identifier && candidate.barcode === context.identifier) score += 180;
  if (query && tokenSimilarity(query, `${candidate.title} ${candidate.author}`) < 0.08 && !context.isbn) score -= 42;
  if (/\b(set|box set|collection|bundle|complete series|takim|seti|koleksiyon)\b/.test(title) && !/\b(set|collection|bundle|takim|seti)\b/.test(query)) score -= 34;
  return score;
}

export function filterByEditionLanguage(candidates = [], languageFilter = 'all') {
  if (!['tr', 'en', 'de'].includes(languageFilter)) return candidates;
  return candidates.filter((candidate) => normalizeLanguage(candidate.language) === languageFilter);
}

export function countLanguages(candidates = []) {
  return {
    turkish: candidates.filter((candidate) => normalizeLanguage(candidate.language) === 'tr').length,
    english: candidates.filter((candidate) => normalizeLanguage(candidate.language) === 'en').length,
    german: candidates.filter((candidate) => normalizeLanguage(candidate.language) === 'de').length,
    all: candidates.length,
  };
}

export function toClientCandidate(candidate) {
  const authors = candidate.authors?.length ? candidate.authors : [candidate.author].filter(Boolean);
  const author = authors.join(', ');
  const editionIdentity = {
    editionTitle: candidate.title,
    editionAuthor: author,
    editionLanguage: candidate.language,
    editionPublisher: candidate.publisher,
    editionYear: candidate.publicationYear,
    editionISBN: candidate.isbn,
    editionBarcode: candidate.barcode,
    editionMediaType: candidate.mediaType,
    editionCover: candidate.coverUrl,
    editionSeries: candidate.series,
    editionIssueNumber: candidate.issueNumber,
    editionSource: candidate.sources.join(', '),
    editionCountryCodes: candidate.countryCodes,
  };
  return {
    id: candidate.id,
    workKey: candidate.workKey,
    source: candidate.sources.join(', '),
    sources: candidate.sources,
    sourceIds: candidate.sourceIds,
    editionIdentity,
    ...editionIdentity,
    title: candidate.title,
    author,
    authors,
    cover_url: candidate.coverUrl,
    language: candidate.language,
    languageLabel: languageLabel(candidate.language),
    publisher: candidate.publisher,
    displayTitle: candidate.title,
    displayAuthor: author,
    displayPublisher: candidate.publisher,
    displayLanguage: candidate.language,
    displayCover: candidate.coverUrl,
    coverCandidates: candidate.coverCandidates || [],
    year: candidate.publicationYear,
    publishedDate: candidate.publishedDate,
    isbn: candidate.isbn,
    isbn10: candidate.isbn10,
    isbn13: candidate.isbn13,
    barcode: candidate.barcode,
    mediaType: candidate.mediaType,
    media_type: candidate.mediaType,
    popularitySignals: candidate.popularitySignals,
    relevanceBucket: candidate.relevanceBucket,
    countryCodes: candidate.countryCodes,
    series: candidate.series,
    seriesPosition: candidate.seriesPosition,
    issueNumber: candidate.issueNumber,
    issue_number: candidate.issueNumber,
    metadataTags: metadataTags(candidate),
    score: Math.round(candidate.score * 100) / 100,
  };
}

export function buildCoverCandidates(candidates = []) {
  const seen = new Set();
  const coverPool = candidates.flatMap((candidate) => {
    const entries = candidate.coverCandidates?.length
      ? candidate.coverCandidates
      : [{ url: candidate.coverUrl, source: candidate.sources?.join(', ') || candidate.source }];
    return entries.filter((entry) => entry?.url).map((entry) => ({ candidate, entry }));
  });
  return coverPool.filter(({ candidate, entry }) => {
    const key = coverCandidateKey(entry.url, { ...candidate, sourceIds: entry.sourceIds || candidate.sourceIds });
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 36).map(({ candidate, entry }) => toClientCandidate({
    ...candidate,
    coverUrl: entry.url,
    coverUrls: { ...candidate.coverUrls, large: entry.url },
    coverCandidates: [entry],
  }));
}

export function coverCandidateKey(value = '', candidate = {}) {
  try {
    const url = new URL(value);
    const openLibraryId = url.pathname.match(/\/b\/(?:id|olid)\/([^/.-]+)/i)?.[1];
    if (openLibraryId) return `openlibrary:${openLibraryId}`;
    if (/books\.google\./i.test(url.hostname) || /googleusercontent\.com$/i.test(url.hostname)) {
      const googleId = url.searchParams.get('id') || candidate.sourceIds?.googleBooks;
      if (googleId) return `google:${googleId}`;
    }
    ['utm_source', 'utm_medium', 'utm_campaign', 'zoom', 'edge', 'source'].forEach((key) => url.searchParams.delete(key));
    url.hash = '';
    return `url:${url.toString()}`;
  } catch {
    return value ? `url:${String(value).split('#')[0]}` : '';
  }
}

function editionKey(candidate) {
  if (candidate.isbn13) return `isbn13:${candidate.isbn13}`;
  if (candidate.isbn10) return `isbn10:${candidate.isbn10}`;
  if (candidate.barcode) return `barcode:${candidate.barcode}`;
  const sourceEdition = candidate.sourceIds?.googleBooks || candidate.sourceIds?.openLibraryEdition || candidate.sourceIds?.dnb;
  if (sourceEdition) return `source:${candidate.source}:${sourceEdition}`;
  return [
    'edition', normalizeSearchText(candidate.title), normalizeSearchText(candidate.author),
    candidate.language, normalizeSearchText(candidate.publisher), candidate.publicationYear,
  ].join(':');
}

function deriveWorkKey(candidate, context) {
  if (context.intent?.id) return `intent:${context.intent.id}`;
  if (candidate.sourceIds?.openLibraryWork) return `openlibrary:${candidate.sourceIds.openLibraryWork}`;
  return `work:${normalizeSearchText(candidate.originalTitle || candidate.title)}:${normalizeSearchText(candidate.authors?.[0] || '')}`;
}

function candidateAuthority(candidate) {
  const base = sourceAuthority[candidate.source] || 60;
  return (base * 10)
    + metadataCompleteness(candidate)
    + Math.max(0, 3 - (candidate.providerPriority ?? 3));
}

function canMergeWithoutIsbn(left, right) {
  if (left.isbn || right.isbn) return false;
  const titleSimilarity = tokenSimilarity(left.title, right.title);
  const authorSimilarity = tokenSimilarity(left.author, right.author);
  if (titleSimilarity < 0.92 || authorSimilarity < 0.82) return false;
  if (left.language && right.language && left.language !== right.language) return false;
  if (left.publisher && right.publisher && normalizeSearchText(left.publisher) !== normalizeSearchText(right.publisher)) return false;
  if (left.publicationYear && right.publicationYear && left.publicationYear !== right.publicationYear) return false;
  return true;
}

function chooseTitleSource(primary, secondary, context) {
  const primaryLanguage = normalizeLanguage(primary.language);
  const secondaryLanguage = normalizeLanguage(secondary.language);
  if (!primaryLanguage && secondaryLanguage) return secondary;
  if (primaryLanguage && !secondaryLanguage) return primary;
  const preferredLanguage = context.languageFilter !== 'all'
    ? context.languageFilter
    : context.preferredSearchLanguage;
  if (preferredLanguage) {
    if (secondaryLanguage === preferredLanguage && primaryLanguage !== preferredLanguage) return secondary;
    if (primaryLanguage === preferredLanguage && secondaryLanguage !== preferredLanguage) return primary;
  }
  return primary;
}

function compareMergeCandidates(left, right) {
  return candidateAuthority(right) - candidateAuthority(left)
    || (Number(left.providerRank || 0) - Number(right.providerRank || 0))
    || stableTextCompare(left.source, right.source)
    || stableTextCompare(left.id, right.id)
    || stableTextCompare(left.title, right.title)
    || stableTextCompare(left.author, right.author)
    || stableTextCompare(left.publisher, right.publisher)
    || stableTextCompare(left.language, right.language)
    || stableTextCompare(left.isbn, right.isbn)
    || stableTextCompare(left.publicationYear, right.publicationYear);
}

function compareRankedCandidates(left, right, context) {
  return languagePreferenceScore(right, context) - languagePreferenceScore(left, context)
    || countryPreferenceScore(right, context) - countryPreferenceScore(left, context)
    || right.relevanceBucket - left.relevanceBucket
    || right.popularityScore - left.popularityScore
    || right.score - left.score
    || tokenSimilarity(normalizeSearchText(context.title || context.query || ''), normalizeSearchText(right.title))
      - tokenSimilarity(normalizeSearchText(context.title || context.query || ''), normalizeSearchText(left.title))
    || metadataQualityScore(right) - metadataQualityScore(left)
    || metadataCompleteness(right) - metadataCompleteness(left)
    || stableTextCompare(left.title, right.title)
    || stableTextCompare(left.author, right.author)
    || stableTextCompare(left.publisher, right.publisher)
    || stableNumericCompare(right.publicationYear, left.publicationYear)
    || stableTextCompare(left.isbn, right.isbn)
    || stableTextCompare(left.source, right.source)
    || stableTextCompare(left.id, right.id);
}

function stableTextCompare(left, right) {
  const normalizedLeft = normalizeSearchText(left || '');
  const normalizedRight = normalizeSearchText(right || '');
  if (normalizedLeft === normalizedRight) return 0;
  return normalizedLeft < normalizedRight ? -1 : 1;
}

function stableNumericCompare(left, right) {
  const leftValue = Number.parseInt(left || '', 10);
  const rightValue = Number.parseInt(right || '', 10);
  if (!Number.isFinite(leftValue) && !Number.isFinite(rightValue)) return 0;
  if (!Number.isFinite(leftValue)) return 1;
  if (!Number.isFinite(rightValue)) return -1;
  return leftValue === rightValue ? 0 : (leftValue < rightValue ? -1 : 1);
}

function isUnknownMetadata(value) {
  return /^(unknown|n\/a|not available|unavailable|undefined)$/i.test(String(value || '').trim());
}

export function metadataQualityScore(candidate = {}) {
  let score = 0;
  if (candidate.author && !isUnknownMetadata(candidate.author)) score += 4;
  else score -= 8;
  if (candidate.isbn) score += 4;
  else score -= 2;
  if (candidate.publisher && !isUnknownMetadata(candidate.publisher)) score += 3;
  else score -= 2;
  if (candidate.publicationYear) score += 2;
  else score -= 1;
  if (candidate.language) score += 2;
  if (candidate.coverUrl) score += 2;
  if ((candidate.sources || []).length > 1) score += 3;
  return Math.max(-18, Math.min(18, score));
}

function isAmbiguousExactTitle(candidate, query) {
  const queryTokens = normalizeSearchText(query).split(' ').filter(Boolean);
  return queryTokens.length <= 1 && normalizeSearchText(candidate.title) === normalizeSearchText(query)
    && (!candidate.author || isUnknownMetadata(candidate.author))
    && !candidate.isbn
    && (!candidate.publisher || isUnknownMetadata(candidate.publisher))
    && !candidate.publicationYear
    && !candidate.coverUrl;
}

function normalizePopularitySignals(signals = {}) {
  return Object.fromEntries(Object.entries(signals || {})
    .map(([key, value]) => [key, Number(value || 0)])
    .filter(([, value]) => value > 0));
}

function mergePopularitySignals(left = {}, right = {}) {
  const merged = { ...left };
  Object.entries(right || {}).forEach(([key, value]) => {
    merged[key] = Math.max(Number(merged[key] || 0), Number(value || 0));
  });
  return normalizePopularitySignals(merged);
}

function chooseCoverSource(primary, secondary) {
  if (primary.coverUrl) return primary;
  return secondary;
}

function normalizeCoverCandidates(input = {}) {
  const legacyCandidates = Array.isArray(input.coverCandidates) ? input.coverCandidates : [];
  const candidates = [
    ...legacyCandidates,
    { url: input.coverUrls?.large, size: 'large' },
    { url: input.coverUrls?.medium, size: 'medium' },
    { url: input.coverUrls?.small, size: 'small' },
    { url: input.coverUrl || input.cover_url || input.editionCover || input.displayCover, size: 'large' },
  ];
  const seen = new Set();
  return candidates.map((entry) => {
    const url = safeCoverUrl(entry?.url || entry?.coverUrl || entry?.cover_url || entry?.displayCover || '');
    if (!url) return null;
    const key = coverCandidateKey(url, input);
    if (!key || seen.has(key)) return null;
    seen.add(key);
    return {
      url,
      source: cleanText(entry?.source || input.source || ''),
      size: entry?.size || '',
      width: entry?.width == null || entry.width === '' ? null : Number.isFinite(Number(entry.width)) ? Number(entry.width) : null,
      height: entry?.height == null || entry.height === '' ? null : Number.isFinite(Number(entry.height)) ? Number(entry.height) : null,
      sourceIds: { ...(input.sourceIds || {}), ...(entry?.sourceIds || {}) },
    };
  }).filter(Boolean);
}

function mergeCoverCandidates(primary, secondary) {
  const combined = [
    ...(primary.coverCandidates || []),
    ...(secondary.coverCandidates || []),
  ];
  return normalizeCoverCandidates({
    ...primary,
    coverCandidates: combined,
    coverUrl: primary.coverUrl || secondary.coverUrl,
  });
}

function mergeCoverUrls(primary = {}, secondary = {}) {
  return {
    small: primary?.small || secondary?.small || '',
    medium: primary?.medium || secondary?.medium || '',
    large: primary?.large || secondary?.large || '',
  };
}

function metadataCompleteness(candidate) {
  return [
    candidate.title, candidate.author, candidate.language, candidate.publisher,
    candidate.publicationYear, candidate.isbn, candidate.coverUrl, candidate.series,
    candidate.barcode, candidate.mediaType, candidate.issueNumber,
  ].filter(Boolean).length;
}

function metadataTags(candidate) {
  return uniqueStrings([
    candidate.publicationYear,
    languageLabel(candidate.language),
    ...(candidate.categories || []),
    candidate.publisher,
    candidate.isbn,
    candidate.series,
    candidate.issueNumber,
  ]).slice(0, 10);
}

function normalizeMediaType(value, candidate = {}) {
  const normalized = String(value || '').trim().toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
  if (['book', 'comic', 'graphic_novel', 'manga'].includes(normalized)) return normalized;
  return inferMediaType(candidate);
}

function cleanIdentifier(value) {
  const text = String(value || '').trim();
  return /^[\d\s+.-]+$/.test(text) ? text.replace(/\D/g, '') : '';
}

function chooseMediaType(primary, secondary) {
  if (primary && primary !== 'book') return primary;
  if (secondary && secondary !== 'book') return secondary;
  return primary || secondary || 'book';
}

function shouldBackfillIntentAuthor(candidate, context) {
  if (candidate.authors?.length || !context.intent?.author) return false;
  const intentSeries = normalizeSearchText(context.intent.series || '');
  const candidateSeries = normalizeSearchText(candidate.series || '');
  if (intentSeries && candidateSeries !== intentSeries) return false;
  const publisher = normalizeSearchText(candidate.publisher || '');
  const publisherMatch = (context.intent.publishers || [])
    .some((value) => publisher.includes(normalizeSearchText(value)));
  const titleMatch = normalizeSearchText(candidate.title).includes(normalizeSearchText(context.query));
  return publisherMatch || titleMatch;
}
