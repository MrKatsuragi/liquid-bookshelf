import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { capMap, clientIp, createRateLimiter } from '../lib/server/rate-limit.js';

test('rate limiter blocks past the limit and opens again after the window', () => {
  let time = 0;
  const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: () => time });
  assert.equal(limiter.hit('a'), false);
  assert.equal(limiter.hit('a'), false);
  assert.equal(limiter.hit('a'), false);
  assert.equal(limiter.blocked('a'), true);
  assert.equal(limiter.hit('a'), true);
  assert.equal(limiter.blocked('b'), false);
  assert.equal(limiter.retryAfter('a'), 1);
  time = 1000;
  assert.equal(limiter.blocked('a'), false);
  assert.equal(limiter.hit('a'), false);
});

test('rate limiter reset clears one key and memory stays bounded', () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 60000, maxKeys: 2 });
  limiter.hit('a'); limiter.hit('a');
  assert.equal(limiter.blocked('a'), true);
  limiter.reset('a');
  assert.equal(limiter.blocked('a'), false);
  limiter.hit('x'); limiter.hit('y'); limiter.hit('z');
  assert.equal(limiter.blocked('x'), false, 'oldest key dropped past maxKeys');
  assert.equal(limiter.blocked('z'), true);
});

test('client IP is the first x-forwarded-for entry', () => {
  const request = new Request('https://example.test', { headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' } });
  assert.equal(clientIp(request), '203.0.113.7');
  assert.equal(clientIp(new Request('https://example.test')), 'unknown');
});

test('capMap drops the oldest entries', () => {
  const map = new Map([[1, 1], [2, 2], [3, 3]]);
  capMap(map, 2);
  assert.deepEqual([...map.keys()], [2, 3]);
});

test('username login is throttled per IP and per username', async () => {
  const source = await readFile(new URL('../app/api/auth/username-login/route.js', import.meta.url), 'utf8');
  assert.match(source, /perIp\.hit\(ip\)/);
  assert.match(source, /perUsername\.blocked\(username\)/);
  assert.match(source, /status: 429/);
  const app = await readFile(new URL('../components/bookshelf-app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("error.status === 429 ? t('loginTooMany')"), 'login shows a too-many-tries message');
});

test('search, cover and rating APIs need a session on Vercel', async () => {
  const { requiresSignIn } = await import('../lib/supabase/signed-in-api.js');
  assert.equal(requiresSignIn('/api/book-search'), true);
  assert.equal(requiresSignIn('/api/book-cover'), true);
  assert.equal(requiresSignIn('/api/book-cover/import'), true);
  assert.equal(requiresSignIn('/api/book-rating'), true);
  assert.equal(requiresSignIn('/api/hot-topics'), false);
  assert.equal(requiresSignIn('/api/auth/username-login'), false);
  assert.equal(requiresSignIn('/api/book-searching'), false);
});

test('overIpLimit answers 429 with Retry-After once an IP is over the limit', async () => {
  const { overIpLimit } = await import('../lib/server/rate-limit.js');
  const limiter = createRateLimiter({ limit: 2, windowMs: 60000 });
  const request = new Request('https://example.test', { headers: { 'x-forwarded-for': '198.51.100.4' } });
  assert.equal(overIpLimit(limiter, request), null);
  assert.equal(overIpLimit(limiter, request), null);
  const limited = overIpLimit(limiter, request);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  for (const route of ['book-search/route.js', 'book-cover/route.js', 'book-rating/route.js', 'book-cover/import/route.js']) {
    const source = await readFile(new URL(`../app/api/${route}`, import.meta.url), 'utf8');
    assert.match(source, /overIpLimit\(perIp, request\)/, route);
  }
});
