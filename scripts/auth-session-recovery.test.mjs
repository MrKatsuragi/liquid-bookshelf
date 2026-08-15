import assert from 'node:assert/strict';
import {
  getJwtClockDiagnostics,
  isAuthSessionError,
  isLikelyClockSkew,
  withAuthRetry,
} from '../lib/supabase/session-recovery.js';

assert.equal(isAuthSessionError({ code: 'PGRST301', message: 'JWT issued at a future time' }), true);
assert.equal(isAuthSessionError({ code: '403', message: 'Session not found' }), true);
assert.equal(isAuthSessionError({ code: '403', message: 'Storage permission denied' }), false);

const payload = Buffer.from(JSON.stringify({ iat: 1_000, exp: 2_000 })).toString('base64url');
const diagnostics = getJwtClockDiagnostics(`header.${payload}.signature`, 1_000_000);
assert.deepEqual(diagnostics, {
  nowMs: 1_000_000,
  nowSeconds: 1_000,
  jwtIatSeconds: 1_000,
  jwtExpSeconds: 2_000,
  jwtNbfSeconds: null,
  differenceSeconds: 0,
});
assert.equal(isLikelyClockSkew({ message: 'JWT issued at a future time' }, { ...diagnostics, differenceSeconds: -60 }), true);

let requestCount = 0;
let refreshCount = 0;
const fakeSupabase = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
    refreshSession: async () => {
      refreshCount += 1;
      return { data: { session: { access_token: 'fresh' } }, error: null };
    },
  },
};
const recovered = await withAuthRetry(
  fakeSupabase,
  async () => {
    requestCount += 1;
    return requestCount === 1
      ? { data: null, error: { code: 'PGRST301', message: 'JWT expired' } }
      : { data: { books: ['book'] }, error: null };
  },
  { context: 'test' },
);
assert.deepEqual(recovered.data, { books: ['book'] });
assert.equal(requestCount, 2);
assert.equal(refreshCount, 1);
assert.equal(recovered.authRecovery.refreshed, true);

let failedRefreshCount = 0;
const refreshFails = await withAuthRetry(
  {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      refreshSession: async () => {
        failedRefreshCount += 1;
        return { data: { session: null }, error: { code: 'invalid_refresh_token', message: 'Refresh token is invalid' } };
      },
    },
  },
  async () => ({ data: null, error: { code: '403', message: 'Session not found' } }),
);
assert.equal(failedRefreshCount, 1);
assert.equal(refreshFails.authRecovery.failed, true);
assert.equal(refreshFails.authRecovery.refreshed, false);

console.log('Auth session recovery regression checks passed.');
