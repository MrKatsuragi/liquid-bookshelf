import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { shouldAutoStartTutorial, shouldReplayTutorial, shouldShowReleaseSplash } from '../lib/onboarding-logic.js';

const source = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');

test('release splash is one-time and independent from tutorial completion', () => {
  assert.equal(shouldShowReleaseSplash({ profileLoaded: true, lastSeenRelease: '2.3.1', currentReleaseId: '2.3.1' }), false);
  assert.equal(shouldShowReleaseSplash({ profileLoaded: true, lastSeenRelease: '2.3.1', currentReleaseId: '2.4.0' }), true);
  assert.equal(shouldShowReleaseSplash({ profileLoaded: true, lastSeenRelease: '2.4.0', currentReleaseId: '2.4.0' }), false);
  assert.equal(shouldAutoStartTutorial({ profileLoaded: true, lastSeenRelease: '2.4.0', currentReleaseId: '2.4.0', onboardingCompleted: true }), false);
});

test('replay is explicit and available to the tester target', () => {
  assert.equal(shouldReplayTutorial({ explicitReplay: false }), false);
  assert.equal(shouldReplayTutorial({ explicitReplay: true }), true);
  assert.match(source, /tester@example\.com/);
  assert.match(source, /data-tour="replay-tutorial"/);
  assert.match(source, /includeReplayTutorial=\{isTutorialTester\}/);
  assert.doesNotMatch(source, /from\('profiles'\)\s*\.from\('profiles'\)/);
});

console.log('Release and onboarding regression checks passed.');
