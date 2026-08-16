import assert from 'node:assert/strict';
import test from 'node:test';
import { countryDefaultLanguage, countryNames, filterCountryOptions, normalizeCountryCode, shouldAutoDetectCountry, supportedCountryCodes } from '../lib/book-search/country.js';
import { filterByEditionLanguage, mergeCandidates, rankCandidates } from '../lib/book-search/candidates.js';
import { shouldAutoStartTutorial, shouldShowReleaseSplash } from '../lib/onboarding-logic.js';
import { buildSearchContext } from '../lib/book-search/query.js';
import { canCacheDiscovery } from '../lib/book-search/search-service.js';
import { normalizeSearchLanguage } from '../lib/book-search/session-language.js';
import { normalizeSearchText } from '../lib/book-search/text.js';
import { createTranslator, dictionaries } from '../lib/i18n.js';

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

test('auto and explicit language contexts remain distinct', () => {
  const auto = buildSearchContext({ query: 'Saftirik', languageFilter: 'auto', countryCode: 'TR', uiLocale: 'en' });
  const explicit = buildSearchContext({ query: 'Saftirik', languageFilter: 'en', countryCode: 'TR', uiLocale: 'en' });
  assert.equal(auto.languageFilter, 'auto');
  assert.equal(auto.preferredSearchLanguage, 'en');
  assert.equal(explicit.languageFilter, 'en');
  assert.equal(explicit.preferredSearchLanguage, 'en');
});

test('search language memory accepts only independent tab values', () => {
  assert.equal(normalizeSearchLanguage('auto'), 'auto');
  assert.equal(normalizeSearchLanguage('tr'), 'tr');
  assert.equal(normalizeSearchLanguage('de'), 'de');
  assert.equal(normalizeSearchLanguage('all'), 'all');
  assert.equal(normalizeSearchLanguage('banana'), 'all');
  assert.equal(normalizeSearchLanguage(''), 'all');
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
