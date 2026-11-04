import { NextResponse } from 'next/server';
import {
  buildCoverCandidates,
  countLanguages,
  filterByEditionLanguage,
  normalizeCandidate,
  rankCandidates,
  toClientCandidate,
} from '@/lib/book-search/candidates';
import { isValidIsbn, normalizeIsbn } from '@/lib/book-search/isbn';
import { countryDefaultLanguage, normalizeCountryCode } from '@/lib/book-search/country';
import { detectIdentifier } from '@/lib/book-search/identifier';
import { providerLabels } from '@/lib/book-search/provider-registry';
import { buildSearchContext } from '@/lib/book-search/query';
import { canCacheDiscovery, discoverBooks } from '@/lib/book-search/search-service';
import { normalizeSearchText } from '@/lib/book-search/text';
import { authorSuggestions, fieldSearchUnavailable, titleSuggestions } from '@/lib/book-search/field-adapters';
import { readBookMetadataCache, writeBookMetadataCache } from '@/lib/server/book-metadata-cache';

export const runtime = 'nodejs';

const memoryCache = new Map();
const cacheVersion = 'search-v3-country-language-v17-field-cover-model';
const memoryCacheTtl = 20 * 60 * 1000;
const resultLimits = { fast: 18, deep: 40 };

export async function GET(request) {
  const startedAt = Date.now();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim() || '';
  const field = ['title', 'author'].includes(searchParams.get('field')) ? searchParams.get('field') : '';
  const title = searchParams.get('title')?.trim() || '';
  const author = searchParams.get('author')?.trim() || '';
  const rawIsbn = searchParams.get('isbn')?.trim() || '';
  const rawIdentifier = searchParams.get('identifier')?.trim() || '';
  const detectedIdentifier = rawIdentifier ? detectIdentifier(rawIdentifier, searchParams.get('identifierType')) : null;
  const detectedIsbn = ['isbn10', 'isbn13'].includes(detectedIdentifier?.type) ? detectedIdentifier.value : '';
  const isbn = normalizeIsbn(rawIsbn || detectedIsbn);
  const identifier = detectedIdentifier && !detectedIsbn && detectedIdentifier.type !== 'text'
    ? detectedIdentifier.value
    : '';
  const identifierType = identifier ? detectedIdentifier.type : '';
  const providerGroup = normalizeProviderGroup(searchParams.get('resultType'));
  const mode = searchParams.get('mode') === 'deep' ? 'deep' : 'fast';
  const languageFilter = normalizeLanguageFilter(searchParams.get('language'));
  const countryCode = normalizeCountryCode(searchParams.get('country'));
  const uiLocale = normalizeUiLocale(searchParams.get('locale'));
  const coverOnly = searchParams.get('coverOnly') === '1';
  const debug = searchParams.get('debug') === '1';
  const searchInput = title || query;

  if (rawIsbn && !isValidIsbn(isbn)) {
    return NextResponse.json({
      error: 'Enter a valid ISBN-10 or ISBN-13.',
      code: 'invalid_isbn',
      results: [],
      diagnostics: emptyDiagnostics(mode),
    }, { status: 400 });
  }
  if (!isbn && !identifier && searchInput.length < 3) {
    return timedJson({ results: [], coverCandidates: [], diagnostics: emptyDiagnostics(mode) }, startedAt);
  }

  const context = buildSearchContext({
    query: searchInput,
    title,
    author,
    isbn,
    identifier,
    identifierType,
    providerGroup,
    mode,
    languageFilter,
    countryCode,
    uiLocale,
    coverOnly,
  });
  const discoveryContext = {
    ...context,
    languageFilter: 'all',
    preferredSearchLanguage: countryDefaultLanguage(countryCode) || context.uiLocale,
    field,
  };
  const broadContext = { ...discoveryContext };
  if (field) { discoveryContext.intent = null; discoveryContext.variants = [searchInput]; discoveryContext.providerVariants = [searchInput]; }
  const discoveryCacheKey = buildDiscoveryCacheKey(discoveryContext);

  try {
    let discovery = await discoverWithCache(field ? `${discoveryCacheKey}|field:${field}` : discoveryCacheKey, discoveryContext);
    if (field && fieldSearchUnavailable(discovery)) throw new Error('Field providers unavailable');
    // Cached rows may predate the client-facing cover aliases. Normalize both
    // cache hits and live provider results through the same canonical model.
    let normalizedCandidates = discovery.candidates.map(normalizeCandidate).filter(Boolean);
    let ranked = rankCandidates(normalizedCandidates, context);
    let languageResults = filterByEditionLanguage(ranked, context.languageFilter);
    let fieldResults = field === 'title' ? titleSuggestions(languageResults, searchInput) : field === 'author' ? authorSuggestions(languageResults, searchInput) : languageResults;
    // A title-scoped search misses typos and "title + author" input; a general search
    // (where Google Books corrects spelling) usually finds them.
    if (field === 'title' && !fieldResults.length) {
      discovery = await discoverWithCache(discoveryCacheKey, broadContext);
      normalizedCandidates = discovery.candidates.map(normalizeCandidate).filter(Boolean);
      ranked = rankCandidates(normalizedCandidates, context);
      languageResults = filterByEditionLanguage(ranked, context.languageFilter);
      fieldResults = titleSuggestions(languageResults, searchInput);
    }
    const languageCounts = countLanguages(normalizedCandidates);
    const filtered = fieldResults
      .filter((candidate) => !coverOnly || candidate.coverUrl)
      .slice(0, coverOnly ? 8 : resultLimits[mode]);
    const diagnostics = buildDiagnostics({
      context,
      discovery,
      ranked,
      languageCounts,
      startedAt,
    });
    return timedJson({
      results: filtered.map(toClientCandidate),
      coverCandidates: buildCoverCandidates(ranked),
      diagnostics: debug ? diagnostics : publicDiagnostics(diagnostics),
      cached: discovery.cached,
    }, startedAt);
  } catch (error) {
    console.error('[Book search] Discovery failed', { error: error?.name || 'SearchError' });
    return NextResponse.json({
      error: 'Book search is temporarily unavailable. You can still enter the details manually.',
      code: 'book_search_unavailable',
      results: [],
      coverCandidates: [],
      diagnostics: emptyDiagnostics(mode),
    }, { status: 503 });
  }
}

async function discoverWithCache(cacheKey, context) {
  const inMemory = memoryCache.get(cacheKey);
  if (inMemory && Date.now() - inMemory.createdAt < memoryCacheTtl) {
    return { ...inMemory.discovery, cached: 'memory' };
  }

  const persistent = await readBookMetadataCache(cacheKey);
  if (persistent?.normalized_data) {
    const discovery = {
      candidates: persistent.normalized_data,
      groups: persistent.source_data?.providers || [],
      rawRecordCount: persistent.normalized_data.length,
      cached: 'supabase',
    };
    memoryCache.set(cacheKey, { createdAt: Date.now(), discovery });
    return discovery;
  }

  const discovery = await discoverBooks(context);
  const cacheable = canCacheDiscovery(discovery);
  if (!context.field || !fieldSearchUnavailable(discovery)) memoryCache.set(cacheKey, { createdAt: Date.now(), discovery });
  if (cacheable) {
    await writeBookMetadataCache({
      cacheKey,
      lookupType: context.isbn ? 'isbn' : 'query',
      queryNormalized: normalizeSearchText(context.identifier || context.query),
      isbn10: context.isbn10,
      isbn13: context.isbn13,
      candidates: discovery.candidates,
      providers: diagnosticProviders(discovery.groups),
      ttlHours: context.isbn ? 24 * 30 : 24,
    });
  }
  return { ...discovery, cached: false };
}

function buildDiscoveryCacheKey(context) {
  return normalizeSearchText([
    cacheVersion,
    context.mode,
    context.uiLocale,
    context.coverOnly ? 'cover' : 'book',
    context.isbn || context.identifier || context.query,
    context.author,
    context.countryCode,
  ].filter(Boolean).join('|'));
}

function buildDiagnostics({ context, discovery, ranked, languageCounts, startedAt }) {
  return {
    mode: context.mode,
    elapsedMs: Date.now() - startedAt,
    query: context.query,
    uiLocale: context.uiLocale,
    languageFilter: context.languageFilter,
    countryCode: context.countryCode,
    preferredSearchLanguage: context.preferredSearchLanguage,
    intent: context.intent?.id || '',
    identifierType: context.identifierType || '',
    rawRecords: discovery.rawRecordCount,
    dedupedEditions: discovery.candidates.length,
    languageCounts,
    providers: diagnosticProviders(discovery.groups),
    registeredProviders: providerLabels(),
    top15: ranked.slice(0, 15).map((candidate) => ({
      title: candidate.title,
      author: candidate.author,
      language: candidate.language,
      publisher: candidate.publisher,
      year: candidate.publicationYear,
      isbn: candidate.isbn,
      source: candidate.sources.join(', '),
      relevanceBucket: candidate.relevanceBucket,
      popularityScore: candidate.popularityScore,
      popularitySignals: candidate.popularitySignals,
      score: Math.round(candidate.score * 100) / 100,
    })),
  };
}

function diagnosticProviders(groups = []) {
  return groups.map((group) => ({
    provider: group.provider,
    records: group.records?.length || group.records || 0,
    totalAvailable: group.totalAvailable ?? null,
    elapsedMs: group.elapsedMs || 0,
    status: group.status || 0,
    failed: Boolean(group.error),
  }));
}

function publicDiagnostics(diagnostics) {
  return {
    mode: diagnostics.mode,
    elapsedMs: diagnostics.elapsedMs,
    languageCounts: diagnostics.languageCounts,
    dedupedEditions: diagnostics.dedupedEditions,
    providerFailures: diagnostics.providers.filter((provider) => provider.failed).length,
  };
}

function emptyDiagnostics(mode) {
  return {
    mode,
    elapsedMs: 0,
    languageCounts: { turkish: 0, english: 0, german: 0, all: 0 },
    dedupedEditions: 0,
    providerFailures: 0,
  };
}

function timedJson(payload, startedAt) {
  const response = NextResponse.json(payload);
  response.headers.set('x-liquid-search-ms', String(Date.now() - startedAt));
  response.headers.set('cache-control', 'public, s-maxage=1200, stale-while-revalidate=300');
  return response;
}

function normalizeLanguageFilter(value) {
  return ['all', 'tr', 'en', 'de'].includes(value) ? value : 'all';
}

function normalizeUiLocale(value) {
  return ['tr', 'en', 'de'].includes(value) ? value : 'en';
}

function normalizeProviderGroup(value) {
  return ['books', 'comics'].includes(value) ? value : 'all';
}
