import assert from 'node:assert/strict';
import test from 'node:test';
import { getHydrationState, isCurrentUserRequest, shouldCreateProfile } from '../lib/auth/hydration.js';

test('profile creation requires a completed, successful profile query', () => {
  assert.equal(shouldCreateProfile({ queryCompleted: false, profile: null, error: null }), false);
  assert.equal(shouldCreateProfile({ queryCompleted: true, profile: null, error: new Error('loading') }), false);
  assert.equal(shouldCreateProfile({ queryCompleted: true, profile: {}, error: null }), false);
  assert.equal(shouldCreateProfile({ queryCompleted: true, profile: null, error: null }), true);
});

test('stale user requests cannot update the current account', () => {
  assert.equal(isCurrentUserRequest({ requestUserId: 'user-a', currentUserId: 'user-a', requestGeneration: 2, currentGeneration: 2 }), true);
  assert.equal(isCurrentUserRequest({ requestUserId: 'user-a', currentUserId: 'user-b', requestGeneration: 2, currentGeneration: 2 }), false);
  assert.equal(isCurrentUserRequest({ requestUserId: 'user-a', currentUserId: 'user-a', requestGeneration: 1, currentGeneration: 2 }), false);
});

test('hydration does not render an empty library before protected data is ready', () => {
  assert.equal(getHydrationState({ authReady: false, profileReady: false, booksLoaded: false, loading: false }), 'loading');
  assert.equal(getHydrationState({ authReady: true, profileReady: true, booksLoaded: false, loading: false }), 'loading');
  assert.equal(getHydrationState({ authReady: true, profileReady: true, booksLoaded: true, loading: false }), 'ready');
  assert.equal(getHydrationState({ authReady: true, profileReady: false, profileError: 'failed', booksLoaded: false, loading: false }), 'profile-error');
});
