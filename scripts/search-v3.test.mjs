import assert from 'node:assert/strict';
import test from 'node:test';
import { countryDefaultLanguage, countryNames, filterCountryOptions, normalizeCountryCode, shouldAutoDetectCountry, supportedCountryCodes } from '../lib/book-search/country.js';
import { countLanguages, filterByEditionLanguage, mergeCandidates, rankCandidates } from '../lib/book-search/candidates.js';
import { shouldAutoStartTutorial, shouldShowReleaseSplash } from '../lib/onboarding-logic.js';
import { buildSearchContext } from '../lib/book-search/query.js';
import { canCacheDiscovery } from '../lib/book-search/search-service.js';
import { normalizeSearchLanguage } from '../lib/book-search/session-language.js';
import { normalizeSearchText } from '../lib/book-search/text.js';
import { createTranslator, dictionaries } from '../lib/i18n.js';
import { release } from '../lib/release.js';

test('Turkish matching is accent-insensitive but preserves display text', () => {
  assert.equal(normalizeSearchText('suc ve ceza'), normalizeSearchText('Suç ve Ceza'));
  const context = buildSearchContext({ query: 'suc', languageFilter: 'tr', countryCode: 'GB' });
  const [edition] = mergeCandidates([{ title: 'Suç ve Ceza', author: 'Fyodor Dostoevsky', language: 'tr', isbn13: '9786053321234' }], context);
  assert.equal(edition.title, 'Suç ve Ceza');
  assert.equal(filterByEditionLanguage([edition], 'tr').length, 1);
});

test('relevance buckets keep unrelated popularity below relevant editions', () => {
  const context = buildSearchContext({ query: 'suc', languageFilter: 'tr' });
  const ranked = rankCandidates(mergeCandidates([
    { id: 'crime', title: 'Suç ve Ceza', authors: ['Fyodor Dostoevsky'], language: 'tr', popularitySignals: { ratingsCount: 1000 } },
    { id: 'obscure', title: 'Suc adlı kitap', authors: ['Unknown'], language: 'tr', popularitySignals: { ratingsCount: 1 } },
    { id: 'popular', title: 'A Famous Unrelated Book', authors: ['Someone Else'], language: 'en', popularitySignals: { ratingsCount: 100000 } },
  ], context), context);
  assert.deepEqual(ranked.slice(0, 2).map((book) => book.id), ['crime', 'obscure']);
});

test('explicit book language overrides country preference', () => {
  const context = buildSearchContext({ query: 'Crime and Punishment', languageFilter: 'tr', countryCode: 'GB', uiLocale: 'en' });
  const ranked = rankCandidates(mergeCandidates([
    { id: 'en', title: 'Crime and Punishment', authors: ['Fyodor Dostoevsky'], language: 'en' },
    { id: 'tr', title: 'Suç ve Ceza', authors: ['Fyodor Dostoevsky'], language: 'tr', isbn13: '9786053321234' },
  ], context), context);
  assert.equal(filterByEditionLanguage(ranked, 'tr')[0].id, 'tr');
  assert.equal(context.countryCode, 'GB');
});

test('country defaults are stable and account values are ISO codes', () => {
  assert.equal(normalizeCountryCode('tr'), 'TR');
  assert.equal(countryDefaultLanguage('TR'), 'tr');
  assert.equal(countryDefaultLanguage('DE'), 'de');
  assert.equal(countryDefaultLanguage('CA'), 'en');
});

test('country auto-detection waits for a loaded profile and runs once per user', () => {
  assert.equal(shouldAutoDetectCountry({ userId: 'user-1', profileReady: false }), false);
  assert.equal(shouldAutoDetectCountry({ userId: 'user-1', profileReady: true, countryCode: 'TR' }), false);
  assert.equal(shouldAutoDetectCountry({ userId: 'user-1', profileReady: true, countryInitializedAt: '2026-08-16T00:00:00.000Z' }), false);
  assert.equal(shouldAutoDetectCountry({ userId: 'user-1', profileReady: true, attemptedUserId: 'user-1' }), false);
  assert.equal(shouldAutoDetectCountry({ userId: 'user-1', profileReady: true }), true);
  assert.equal(normalizeCountryCode('tr'), 'TR');
  assert.equal(normalizeCountryCode('CA'), 'CA');
  assert.equal(normalizeCountryCode('not-a-country'), '');
});

test('provider degradation is not cacheable but disabled optional providers are', () => {
  assert.equal(canCacheDiscovery({ candidates: [{ title: 'Found' }], groups: [{ error: 'http 429' }] }), false);
  assert.equal(canCacheDiscovery({ candidates: [{ title: 'Found' }], groups: [{ error: 'not configured', disabled: true }] }), true);
});

test('All Editions uses country preference while explicit language overrides it', () => {
  const all = buildSearchContext({ query: 'Saftirik', languageFilter: 'all', countryCode: 'TR', uiLocale: 'en' });
  const explicit = buildSearchContext({ query: 'Saftirik', languageFilter: 'en', countryCode: 'TR', uiLocale: 'en' });
  assert.equal(all.languageFilter, 'all');
  assert.equal(all.preferredSearchLanguage, 'tr');
  assert.equal(explicit.languageFilter, 'en');
  assert.equal(explicit.preferredSearchLanguage, 'en');
});

test('search language memory accepts only independent tab values', () => {
  assert.equal(normalizeSearchLanguage('auto'), 'all');
  assert.equal(normalizeSearchLanguage('tr'), 'tr');
  assert.equal(normalizeSearchLanguage('de'), 'de');
  assert.equal(normalizeSearchLanguage('all'), 'all');
  assert.equal(normalizeSearchLanguage('banana'), 'all');
  assert.equal(normalizeSearchLanguage(''), 'all');
});

test('aggregate language counts dedupe duplicate ISBN editions', () => {
  const context = buildSearchContext({ query: 'Metro 2033', languageFilter: 'all', countryCode: 'TR' });
  const editions = mergeCandidates([
    { id: 'google-1', title: 'Metro 2033', author: 'Dmitry Glukhovsky', language: 'en', isbn13: '9780000000000' },
    { id: 'open-library-1', title: 'Metro 2033', author: 'Dmitry Glukhovsky', language: 'en', isbn13: '9780000000000' },
    { id: 'turkish-1', title: 'Metro 2033', author: 'Dmitry Glukhovsky', language: 'tr', isbn13: '9780000000001' },
  ], context);
  assert.equal(editions.length, 2);
  assert.deepEqual(countLanguages(editions), { turkish: 1, english: 1, german: 0, all: 2 });
});

test('ranking is independent of provider arrival order', () => {
  const context = buildSearchContext({ query: 'Metro', languageFilter: 'tr', countryCode: 'TR' });
  const providers = [
    { id: 'google', title: 'Metro 2033', author: 'Dmitry Glukhovsky', language: 'tr', isbn13: '9786059127349', publisher: 'Panama Yayıncılık', year: '2015', coverUrl: 'https://example.test/metro-2033.jpg', source: 'Google Books' },
    { id: 'open-library', title: 'Metro 2035', author: 'Dmitry Glukhovsky', language: 'tr', isbn13: '9786059127356', publisher: 'Panama Yayıncılık', year: '2016', coverUrl: 'https://example.test/metro-2035.jpg', source: 'Open Library Edition' },
    { id: 'generic', title: 'metro', author: 'Unknown Author', language: 'tr', source: 'Google Books' },
    { id: 'duplicate', title: 'Metro 2033', author: 'Dmitry Glukhovsky', language: 'tr', isbn13: '9786059127349', publisher: 'Panama Yayıncılık', year: '2015', source: 'Open Library Edition' },
  ];
  const expected = rankCandidates(mergeCandidates(providers, context), context).map((book) => book.id);
  const permutations = [
    [0, 1, 2, 3],
    [3, 2, 0, 1],
    [2, 1, 3, 0],
  ];
  for (const order of permutations) {
    const ranked = rankCandidates(mergeCandidates(order.map((index) => providers[index]), context), context);
    assert.deepEqual(ranked.map((book) => book.id), expected);
  }
  assert.ok(expected.indexOf('generic') > expected.indexOf('google'));
});

test('release splash and profile use the same canonical release', () => {
  assert.equal(release.version, '2.3.1');
  assert.equal(release.displayVersion, 'v2.3.1');
  assert.match(release.releaseNotesUrl, /v2\.3\.1$/);
});

test('country picker exposes the complete ISO list and searches codes and aliases', () => {
  const countries = countryNames('en');
  assert.equal(countries.length, 249);
  assert.equal(countries.length, supportedCountryCodes().length);
  for (const code of ['TR', 'CA', 'GB', 'US', 'DE', 'JP', 'KR', 'ZA', 'ZW']) {
    assert.ok(countries.some((country) => country.code === code));
  }
  assert.equal(filterCountryOptions(countries, 'can')[0].code, 'CA');
  assert.equal(filterCountryOptions(countries, 'TR')[0].code, 'TR');
  assert.equal(filterCountryOptions(countries, 'jap')[0].code, 'JP');
  assert.equal(filterCountryOptions(countryNames('de'), 'deu')[0].code, 'DE');
});

test('country labels use localized names and unset search stays global', () => {
  const englishCountries = countryNames('en');
  const labelFor = (code) => englishCountries.find((country) => country.code === code)?.name;
  assert.equal(labelFor('TR'), 'Türkiye');
  assert.equal(labelFor('CA'), 'Canada');
  assert.equal(labelFor('GB'), 'United Kingdom');
  assert.equal(labelFor('DE'), 'Germany');
  assert.equal(createTranslator('en')('globalSearch'), 'Global search');
  assert.equal(dictionaries.en.countryNeedsMigration, undefined);
  assert.equal(dictionaries.tr.countryNeedsMigration, undefined);
  assert.equal(dictionaries.de.countryNeedsMigration, undefined);
});

test('profile state is required before automatic splash or tutorial decisions', () => {
  assert.equal(shouldShowReleaseSplash({ profileLoaded: false, lastSeenRelease: '', currentReleaseId: '2.3.1' }), false);
  assert.equal(shouldAutoStartTutorial({ profileLoaded: false, lastSeenRelease: '2.3.1', currentReleaseId: '2.3.1' }), false);
  assert.equal(shouldShowReleaseSplash({ profileLoaded: true, lastSeenRelease: '2.3.1', currentReleaseId: '2.3.1' }), false);
  assert.equal(shouldAutoStartTutorial({ profileLoaded: true, lastSeenRelease: '2.3.1', currentReleaseId: '2.3.1', onboardingCompleted: true }), false);
});

test('automatic onboarding decisions are one-time while explicit replay remains available', () => {
  assert.equal(shouldShowReleaseSplash({ profileLoaded: true, lastSeenRelease: '', currentReleaseId: '2.3.1' }), true);
  assert.equal(shouldShowReleaseSplash({ profileLoaded: true, lastSeenRelease: '', currentReleaseId: '2.3.1', alreadyEvaluated: true }), false);
  assert.equal(shouldAutoStartTutorial({ profileLoaded: true, lastSeenRelease: '2.3.1', currentReleaseId: '2.3.1' }), true);
  assert.equal(shouldAutoStartTutorial({ profileLoaded: true, lastSeenRelease: '2.3.1', currentReleaseId: '2.3.1', alreadyEvaluated: true }), false);
});
