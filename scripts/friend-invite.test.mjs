import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInviteToken, inviteLifetimeMs, readInviteToken } from '../lib/social/invite.js';

const inviter = '0f8fad5b-d9cb-469f-a165-70867728950e';
const secret = 'synthetic-test-secret';

test('an invite token names its inviter until it expires', () => {
  const now = Date.UTC(2026, 11, 5);
  const token = createInviteToken(inviter, secret, now);
  assert.equal(readInviteToken(token, secret, now + 1000), inviter);
  assert.equal(readInviteToken(token, secret, now + inviteLifetimeMs + 2000), null, 'expired');
});

test('forged, edited or foreign tokens are refused', () => {
  const now = Date.UTC(2026, 11, 5);
  const token = createInviteToken(inviter, secret, now);
  const [, expiry, signature] = token.split('.');
  assert.equal(readInviteToken(token, 'another-secret', now), null);
  assert.equal(readInviteToken(`1b4e28ba-2fa1-11d2-883f-0016d3cca427.${expiry}.${signature}`, secret, now), null, 'other inviter');
  assert.equal(readInviteToken(`${inviter}.zzzzzz.${signature}`, secret, now), null, 'longer expiry');
  for (const bad of ['', 'x', null, `${inviter}.${expiry}`, 'a'.repeat(500)]) assert.equal(readInviteToken(bad, secret, now), null);
  assert.throws(() => createInviteToken('not-a-user', secret, now));
  assert.throws(() => createInviteToken(inviter, '', now));
});

test('the invite route checks origin, sign-in and the token before writing a friendship', () => {
  const route = readFileSync(new URL('../app/api/invite/route.js', import.meta.url), 'utf8');
  const post = route.slice(route.indexOf('export async function POST'));
  const order = ["signedIn(request)", 'perUser.hit', 'readInviteToken', "from('friendships')"].map((needle) => post.indexOf(needle));
  assert.ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), order.join());
  assert.ok(route.includes("request.headers.get('origin') !== url.origin"));
});
