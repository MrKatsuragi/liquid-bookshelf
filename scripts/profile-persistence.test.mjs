import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  isMissingCountryColumnError,
  mergeProfileData,
  normalizeReleaseId,
  PROFILE_COUNTRY_SELECT,
} from '../lib/profile-persistence.js';

const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
const fieldSearchSource = await readFile(new URL('../components/book-field-search.js', import.meta.url), 'utf8');

function functionBody(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} exists`);
  const next = source.indexOf('\n  async function ', start + 10);
  return source.slice(start, next === -1 ? undefined : next);
}

test('country fields are separate from core profile fields and merge without losing them', () => {
  assert.match(PROFILE_COUNTRY_SELECT, /country_code/);
  assert.equal(mergeProfileData(
    { last_seen_release: '2.3.2', onboarding_completed_at: '2026-08-16T00:00:00.000Z' },
    null,
  ).onboarding_completed_at, '2026-08-16T00:00:00.000Z');
  assert.equal(mergeProfileData({ username: 'a' }, { country_code: 'TR' }).country_code, 'TR');
  assert.equal(normalizeReleaseId('v2.3.1'), '2.3.1');
});

test('missing country columns are recognised from Postgres and PostgREST errors only', () => {
  assert.equal(isMissingCountryColumnError(null), false);
  assert.equal(isMissingCountryColumnError({ code: '42703', message: 'column profiles.country_code does not exist' }), true);
  assert.equal(isMissingCountryColumnError({ code: 'PGRST204', message: "Could not find the 'country_initialized_at' column of 'profiles' in the schema cache" }), true);
  assert.equal(isMissingCountryColumnError({ message: "Could not find the 'language_initialized_at' column of 'profiles' in the schema cache" }), true);
  assert.equal(isMissingCountryColumnError({ code: '42703', message: 'column profiles.app_language does not exist' }), false);
  assert.equal(isMissingCountryColumnError({ code: '42501', message: 'permission denied for table profiles' }), false);
  assert.equal(isMissingCountryColumnError({ message: 'JWT expired' }), false);
});

test('country persistence fails safe when the hosted schema is older', () => {
  const profileLoad = functionBody('loadUserProfile');
  // Country columns are never part of the core profile selects, so older schemas still load profiles.
  assert.doesNotMatch(profileLoad, /select\('[^']*country_code/);
  assert.match(profileLoad, /select\(PROFILE_COUNTRY_SELECT\)/);
  assert.match(profileLoad, /isMissingCountryColumnError\(countryResult\.error\)/);
  assert.match(profileLoad, /profileCountryColumnsAvailableRef\.current = false/);
  // A failed country read must never trigger auto-detection that could overwrite a saved country.
  assert.match(profileLoad, /countryDetectionAttemptRef\.current = userId/);

  const save = functionBody('saveCountryPreference');
  assert.match(save, /profileCountryColumnsAvailableRef\.current === false\) return true/);
  assert.match(save, /isMissingCountryColumnError\(error\)\) \{\s*profileCountryColumnsAvailableRef\.current = false;\s*return true;/);
  assert.match(save, /if \(!detected\) showNotice\(t\('countrySaveFailed'\)/);

  // Saving the app language must not depend on the optional columns.
  const quickChange = functionBody('handleAppLanguageQuickChange');
  assert.doesNotMatch(quickChange, /language_initialized_at/);
  assert.match(functionBody('markLanguageInitialized'), /isMissingCountryColumnError\(error\)\) profileCountryColumnsAvailableRef\.current = false/);
});

test('country is part of every book search request and lookup cache key', () => {
  const requests = source.match(/buildBookSearchRequest\(/g) || [];
  const countries = source.match(/country: countryCode,/g) || [];
  assert.equal(requests.length, countries.length, 'every call passes country');
  for (const match of source.matchAll(/const cacheKey = `[^`]*`/g)) {
    assert.match(match[0], /countryCode \|\| 'none'/);
  }
  assert.match(fieldSearchSource, /const key = `[^`]*\$\{country \|\| 'none'\}`/);
});

test('search language is remembered per tab through one normalised handler', () => {
  assert.match(source, /'liquid-bookshelf:book-search-language'/);
  assert.match(source, /window\.sessionStorage\.getItem\(searchLanguageStorageKey\)/);
  assert.match(source, /setSearchLanguage\(readSearchLanguageSession\(\)\)/);
  assert.match(source, /function handleSearchLanguageChange\(nextLanguage\)[\s\S]*normalizeSearchLanguage[\s\S]*writeSearchLanguageSession/);
  assert.doesNotMatch(source, /setSearchLanguage\('all'\)/);
});

test('suggestion cover enrichment is wired for searches and field suggestions', () => {
  assert.match(source, /enrichVisibleSuggestionCovers\(data\.results, generation\)/);
  assert.match(source, /enrichVisibleSuggestionCovers\(cached\.results, generation\)/);
  assert.match(fieldSearchSource, /enrichSuggestionCovers\(next,/);
});

console.log('Profile persistence regression checks passed.');
