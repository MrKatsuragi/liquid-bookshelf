import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  mergeProfileData,
  normalizeReleaseId,
  PROFILE_BASIC_SELECT,
  PROFILE_CORE_SELECT,
  PROFILE_COUNTRY_SELECT,
} from '../lib/profile-persistence.js';

const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');

test('profile core fields load independently from optional country fields', () => {
  assert.match(PROFILE_CORE_SELECT, /onboarding_completed_at/);
  assert.match(PROFILE_CORE_SELECT, /last_seen_release/);
  assert.doesNotMatch(PROFILE_CORE_SELECT, /country_code/);
  assert.match(PROFILE_COUNTRY_SELECT, /country_code/);
  assert.equal(mergeProfileData(
    { last_seen_release: 'v2.3.1', onboarding_completed_at: '2026-08-16T00:00:00.000Z' },
    null,
  ).onboarding_completed_at, '2026-08-16T00:00:00.000Z');
  assert.equal(normalizeReleaseId('v2.3.1'), '2.3.1');
});

test('country-column fallback does not drop splash or tutorial fields', () => {
  assert.match(source, /select\(PROFILE_CORE_SELECT\)/);
  assert.match(source, /select\(PROFILE_COUNTRY_SELECT\)/);
  assert.match(source, /select\(PROFILE_BASIC_SELECT\)/);
  assert.match(source, /setLastSeenRelease\(normalizeReleaseId\(profile\.last_seen_release/);
  assert.match(source, /setOnboardingCompleted\(Boolean\(profile\.onboarding_completed_at\)\)/);
  assert.match(source, /setUpdateSplashOpen\(false\)/);
  assert.match(source, /setUpdateSplashOpen\(false\);\s*$/m);
});

console.log('Profile persistence regression checks passed.');
