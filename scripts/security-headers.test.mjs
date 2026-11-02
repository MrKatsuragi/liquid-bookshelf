import test from 'node:test';
import assert from 'node:assert/strict';
import nextConfig from '../next.config.js';

test('every route sends baseline security headers', async () => {
  const rules = await nextConfig.headers();
  const all = rules.find((rule) => rule.source === '/:path*');
  assert.ok(all, 'catch-all header rule');
  const headers = Object.fromEntries(all.headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['permissions-policy'], /camera=\(self\)/);
  assert.equal(nextConfig.poweredByHeader, false);
});
