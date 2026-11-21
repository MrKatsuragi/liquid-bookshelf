import { after, NextResponse } from 'next/server';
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
import { discoverBooks, discoveryCacheHours } from '@/lib/book-search/search-service';
import { beforeDeadline, stagedAttempts } from '@/lib/book-search/staged-attempts';
import { normalizeSearchText } from '@/lib/book-search/text';
import { authorSuggestions, fieldSearchUnavailable, titleSuggestions } from '@/lib/book-search/field-adapters';
import { readBookMetadataCache, writeBookMetadataCache } from '@/lib/server/book-metadata-cache';
import { capMap, createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const memoryCache = new Map();
const cacheVersion = 'search-v3-country-language-v18-media-type';
const memoryCacheTtl = 20 * 60 * 1000;
const resultLimits = { fast: 18, deep: 40 };
// Longest search text accepted; longer input is cut (no real title or author is this long).
const maxInputLength = 200;
const maxMemoryEntries = 300;
// Once some books are found, the follow-up searches (language, general) get this long from the
// start of the request; a slower one finishes in the background and fills the cache for next
// time (user choice 2026-11-21: 2.5 s).
const answerBudgetMs = 2500;
// Typing in the title and author boxes searches as you go, so this leaves plenty of room.
const perIp = createRateLimiter({ limit: 90, windowMs: 60 * 1000 });

export async function GET(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const startedAt = Date.now();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim().slice(0, maxInputLength) || '';
  const field = ['title', 'author'].includes(searchParams.get('field')) ? searchParams.get('field') : '';
  const title = searchParams.get('title')?.trim().slice(0, maxInputLength) || '';
  const author = searchParams.get('author')?.trim().slice(0, maxInputLength) || '';
  const rawIsbn = searchParams.get('isbn')?.trim().slice(0, 40) || '';
  const rawIdentifier = searchParams.get('identifier')?.trim().slice(0, 80) || '';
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

  // The shared pool is language-neutral (one cache entry for every filter). When it holds too
  // few matches, ask the providers for the chosen language's editions, then (title box only)
  // run a general search, where Google Books corrects spelling and "title + author" input.
  const primaryKey = field ? `${discoveryCacheKey}|field:${field}` : discoveryCacheKey;
  const attempts = [[primaryKey, discoveryContext]];
  if (context.languageFilter !== 'all' && !coverOnly) attempts.push([`${primaryKey}|lang:${context.languageFilter}`, { ...discoveryContext, languageFilter: context.languageFilter, preferredSearchLanguage: context.languageFilter }]);
  if (field === 'title') attempts.push([discoveryCacheKey, broadContext]);

  try {
    const pool = new Map();
    let discovery = null, normalizedCandidates = [], ranked = [], fieldResults = [];
    // A slow first answer (over 0.6 s) starts the language and general searches at once instead
    // of one after another; a quick one keeps them waiting as before (user choice 2026-11-21).
    const staged = stagedAttempts(attempts.length, (index) => discoverWithCache(...attempts[index]));
    for (const index of attempts.keys()) {
      if (index > 0 && fieldResults.length >= 3) break;
      const next = index > 0 && fieldResults.length > 0
        ? await beforeDeadline(staged.get(index), startedAt + answerBudgetMs)
        : await staged.get(index);
      if (!next) {
        after(() => staged.settled());
        break;
      }
      if (index === 0 && field && fieldSearchUnavailable(next)) throw new Error('Field providers unavailable');
      discovery = discovery
        ? { ...discovery, groups: [...discovery.groups, ...next.groups], rawRecordCount: discovery.rawRecordCount + next.rawRecordCount }
        : next;
      // Cached rows may predate the client-facing cover aliases. Normalize both
      // cache hits and live provider results through the same canonical model.
      for (const candidate of next.candidates.map(normalizeCandidate).filter(Boolean)) if (!pool.has(candidate.id)) pool.set(candidate.id, candidate);
      normalizedCandidates = [...pool.values()];
      ranked = rankCandidates(normalizedCandidates, context);
      const languageResults = filterByEditionLanguage(ranked, context.languageFilter);
      fieldResults = field === 'title' ? titleSuggestions(languageResults, searchInput) : field === 'author' ? authorSuggestions(languageResults, searchInput) : languageResults;
    }
    staged.stop();
    discovery = { ...discovery, candidates: normalizedCandidates };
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
    capMap(memoryCache, maxMemoryEntries);
    return discovery;
  }

  const discovery = await discoverBooks(context);
  const ttlHours = discoveryCacheHours(discovery, { isbn: Boolean(context.isbn) });
  if (!context.field || !fieldSearchUnavailable(discovery)) {
    memoryCache.set(cacheKey, { createdAt: Date.now(), discovery });
    capMap(memoryCache, maxMemoryEntries);
  }
  if (ttlHours > 0) {
    await writeBookMetadataCache({
      cacheKey,
      lookupType: context.isbn ? 'isbn' : 'query',
      queryNormalized: normalizeSearchText(context.identifier || context.query),
      isbn10: context.isbn10,
      isbn13: context.isbn13,
      candidates: discovery.candidates,
      providers: diagnosticProviders(discovery.groups),
      ttlHours,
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
