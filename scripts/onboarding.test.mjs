import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onboardingDone, TOUR_REVISION_AT } from '../lib/onboarding.js';
import { APP_VERSION, CURRENT_RELEASE_ID } from '../lib/release.js';

test('the welcome tour shows again to accounts that finished it before the current revision', () => {
  assert.equal(onboardingDone(''), false);
  assert.equal(onboardingDone(null), false);
  assert.equal(onboardingDone('2026-11-02T10:00:00Z'), false);
  assert.equal(onboardingDone(TOUR_REVISION_AT), true);
  assert.equal(onboardingDone('2026-11-06T10:00:00Z'), true);
});

test('the app reads the tour state through the revision check, and v3.1.1 keeps the 3.1 splash', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('setOnboardingCompleted(onboardingDone(profile.onboarding_completed_at));'));
  assert.ok(app.includes('setOnboardingCompleted(onboardingDone(data?.onboarding_completed_at));'));
  assert.ok(!app.includes('setOnboardingCompleted(Boolean('));
  assert.equal(APP_VERSION, '3.1.1');
  assert.equal(CURRENT_RELEASE_ID, '3.1.0');
});
