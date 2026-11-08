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

test('the app reads the tour state through the revision check, and 3.2 shows its own splash', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('setOnboardingCompleted(onboardingDone(profile.onboarding_completed_at));'));
  assert.ok(app.includes('setOnboardingCompleted(onboardingDone(data?.onboarding_completed_at));'));
  assert.ok(!app.includes('setOnboardingCompleted(Boolean('));
  assert.equal(APP_VERSION, '3.2.1'); // a patch keeps the 3.2 splash
  assert.equal(CURRENT_RELEASE_ID, '3.2.0');
});

test('menu tours are saved in the account (with the browser copy) and the welcome tour time never predates its revision', () => {
  const app = readFileSync(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  const migration = readFileSync(new URL('../supabase/migrations/20261105043000_profile_seen_tours.sql', import.meta.url), 'utf8');
  assert.match(migration, /add column if not exists seen_tours text\[\] not null default '\{\}'/);
  assert.ok(app.includes(".select('seen_tours').eq('user_id', userId).maybeSingle()"));
  assert.ok(app.includes(".update({ seen_tours: [...accountTours] }).eq('user_id', accountToursUser)"));
  // Menu tours wait for the account's list, so a tour seen on another device doesn't flash up.
  assert.ok(app.includes('toursLoadedFor !== session?.user?.id'));
  assert.ok(app.includes('new Date(Math.max(Date.now(), Date.parse(TOUR_REVISION_AT))).toISOString()'));
});
