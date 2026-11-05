import { NextResponse } from 'next/server';
import {
  authenticateUsernameRequest,
  genericAuthError,
  normalizeUsername,
} from '@/lib/server/username-auth';
import { clientIp, createRateLimiter } from '@/lib/server/rate-limit';

// Password-guessing guard: at most 10 tries a minute from one IP, and 8 wrong passwords per
// username in 15 minutes from anywhere. A correct password clears the username's count.
const perIp = createRateLimiter({ limit: 10, windowMs: 60 * 1000 });
const perUsername = createRateLimiter({ limit: 8, windowMs: 15 * 60 * 1000 });
const tooManyError = 'Too many sign-in attempts. Please wait a few minutes and try again.';

function tooMany(retryAfter) {
  return NextResponse.json({ error: tooManyError }, { status: 429, headers: { 'Retry-After': String(retryAfter || 60) } });
}

export async function POST(request) {
  const ip = clientIp(request);
  if (perIp.hit(ip)) return tooMany(perIp.retryAfter(ip));

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  const username = normalizeUsername(body?.username).slice(0, 64);
  if (username && perUsername.blocked(username)) return tooMany(perUsername.retryAfter(username));

  const result = await authenticateUsernameRequest(body);
  if (result.status === 401 && username) perUsername.hit(username);
  if (result.status === 200 && username) perUsername.reset(username);
  return NextResponse.json(result.body, { status: result.status });
}
