import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isPassiveSameAccountAuthEvent } from '../lib/auth/session-events.js';
import {
  authenticateUsername,
  normalizeUsername,
  resolveSupabaseServerSecret,
} from '../lib/server/username-auth.js';
import { appSource as readAppSource } from './app-source.mjs';

const appSource = readAppSource();
const routeSource = await readFile(new URL('../app/api/auth/username-login/route.js', import.meta.url), 'utf8');

test('same-account resume and token events do not request hydration', () => {
  let hydrations = 1;
  for (let index = 0; index < 10; index += 1) {
    for (const browserEvent of ['blur', 'visibility-hidden', 'focus', 'visibility-visible']) {
      assert.ok(browserEvent);
    }
    if (!isPassiveSameAccountAuthEvent('SIGNED_IN', 'user-a', 'user-a')) hydrations += 1;
  }
  if (!isPassiveSameAccountAuthEvent('TOKEN_REFRESHED', 'user-a', 'user-a')) hydrations += 1;
  if (!isPassiveSameAccountAuthEvent('USER_UPDATED', 'user-a', 'user-a')) hydrations += 1;
  assert.equal(hydrations, 1);
  assert.equal(isPassiveSameAccountAuthEvent('SIGNED_IN', 'user-b', 'user-a'), false);
  assert.doesNotMatch(appSource, /addEventListener\(['"](?:focus|blur|visibilitychange|pageshow)/);
});

test('username login resolves case-insensitively and returns only a session', async () => {
  assert.equal(normalizeUsername('  AdaExample  '), 'adaexample');
  const calls = [];
  const dependencies = {
    resolveUserId: async (username) => {
      calls.push(normalizeUsername(username));
      return { userId: 'user-a', unavailable: false, error: null };
    },
    createAdmin: () => ({ auth: { admin: { getUserById: async () => ({ data: { user: { email: 'private@example.com' } }, error: null }) } } }),
    createAuth: () => ({ auth: { signInWithPassword: async ({ email, password }) => (
      email === 'private@example.com' && password === 'correct'
        ? { data: { session: { access_token: 'session-token' } }, error: null }
        : { data: null, error: new Error('invalid') }
    ) } }),
  };
  const lower = await authenticateUsername('adaexample', 'correct', dependencies);
  const upper = await authenticateUsername('ADAEXAMPLE', 'correct', dependencies);
  assert.deepEqual(lower, { access_token: 'session-token' });
  assert.deepEqual(upper, lower);
  assert.deepEqual(calls, ['adaexample', 'adaexample']);
  assert.equal('email' in lower, false);
  assert.doesNotMatch(routeSource, /resolvedEmail|\.email/);
});

test('unknown username and wrong password share the same empty result', async () => {
  const unknown = await authenticateUsername('missing-user', 'correct', {
    resolveUserId: async () => ({ userId: null, unavailable: false, error: null }),
  });
  const wrongPassword = await authenticateUsername('adaexample', 'wrong', {
    resolveUserId: async () => ({ userId: 'user-a', unavailable: false, error: null }),
    createAdmin: () => ({ auth: { admin: { getUserById: async () => ({ data: { user: { email: 'private@example.com' } }, error: null }) } } }),
    createAuth: () => ({ auth: { signInWithPassword: async () => ({ data: null, error: new Error('invalid') }) } }),
  });
  assert.equal(unknown, null);
  assert.equal(wrongPassword, null);
});

test('server secret supports current and legacy server-only variable names', () => {
  assert.equal(resolveSupabaseServerSecret({ SUPABASE_SECRET_KEY: 'new-secret' }), 'new-secret');
  assert.equal(resolveSupabaseServerSecret({ SUPABASE_SERVICE_ROLE_KEY: 'legacy-secret' }), 'legacy-secret');
  assert.equal(resolveSupabaseServerSecret({}), '');
});

test('login uses one semantic form and actual autofilled form values', () => {
  const formStart = appSource.indexOf('<form onSubmit={signIn}');
  const formEnd = appSource.indexOf('</form>', formStart);
  const form = appSource.slice(formStart, formEnd);
  assert.match(form, /name="signin_identifier"[\s\S]*required/);
  assert.match(form, /name="password"[\s\S]*required/);
  assert.match(form, /button type="submit"/);
  assert.match(appSource, /new FormData\(event\.currentTarget\)/);
  assert.match(appSource, /signInPendingRef\.current/);
  // Enter: submits when a password is there, otherwise moves to the password box.
  assert.match(form, /onKeyDown=.*event\.key !== 'Enter'.*event\.preventDefault\(\).*requestSubmit\(\).*signInPasswordRef\.current\?\.focus\(\)/);
  assert.match(form, /enterKeyHint="next"/);
  assert.match(form, /enterKeyHint="go"/);
});

test('email login keeps the direct Supabase password flow', () => {
  assert.match(appSource, /signInWithPassword\(\{ email: identifier, password: submittedPassword \}\)/);
  assert.match(appSource, /if \(\/\^\[\^\\s@\]\+@/);
});

test('book mutations patch local state and never call a full refresh', () => {
  const mutations = appSource.slice(appSource.indexOf('async function saveBook'), appSource.indexOf('async function exportLibraryToExcel'));
  assert.match(mutations, /\[hydratedBook, \.\.\.currentBooks\]/);
  assert.match(mutations, /item\.id === book\.id \? hydratedBook : item/);
  assert.match(mutations, /removeBooksFromState\(ids\)/);
  assert.match(mutations, /updateBookInState\(book\.id, \{ is_read: isRead \}\);[\s\S]*updateBookInState\(book\.id, \{ is_read: book\.is_read \}\)/);
  assert.match(mutations, /status: 'lent', lent_to: name/);
  assert.doesNotMatch(mutations, /refreshLibrary\(/);
  assert.doesNotMatch(appSource, /(?:window\.)?location\.reload\(|router\.refresh\(/);
});
