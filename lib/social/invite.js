// Friend invite links: https://…/?invite=TOKEN. Whoever opens one while signed in (or right after
// signing in or up in the same browser) becomes friends with the reader who made it, without a
// request to accept. The token is the inviter's id and an expiry, signed with a server-only key,
// so it can't be forged or pointed at someone else. It works for anyone holding it until it
// expires (14 days); that is the point of an invite link.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const inviteLifetimeMs = 14 * 24 * 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function signature(secret, payload) {
  return createHmac('sha256', `friend-invite:${secret}`).update(payload).digest('base64url').slice(0, 32);
}

export function createInviteToken(inviterId, secret, now = Date.now()) {
  if (!secret || !uuid.test(String(inviterId))) throw new Error('Invite unavailable');
  const payload = `${inviterId}.${Math.floor((now + inviteLifetimeMs) / 1000).toString(36)}`;
  return `${payload}.${signature(secret, payload)}`;
}

// The inviter's id, or null when the token is malformed, forged or expired.
export function readInviteToken(token, secret, now = Date.now()) {
  if (!secret || typeof token !== 'string' || token.length > 120) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !uuid.test(parts[0]) || !/^[0-9a-z]{1,10}$/.test(parts[1])) return null;
  const expected = Buffer.from(signature(secret, `${parts[0]}.${parts[1]}`));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (parseInt(parts[1], 36) * 1000 < now) return null;
  return parts[0].toLowerCase();
}
