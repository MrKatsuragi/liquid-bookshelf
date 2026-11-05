import { NextResponse } from 'next/server';
import { isValidUsername, resolveUsernameUserId } from '@/lib/server/username-auth';
import { clientIp, createRateLimiter } from '@/lib/server/rate-limit';

// Sign-up checks a username as it is typed, so this allows a steady pace but not a sweep
// of the whole username list.
const perIp = createRateLimiter({ limit: 30, windowMs: 60 * 1000 });

export async function POST(request) {
  const ip = clientIp(request);
  if (perIp.hit(ip)) {
    return NextResponse.json({ available: false, rateLimited: true }, { status: 429, headers: { 'Retry-After': String(perIp.retryAfter(ip)) } });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ available: false }, { status: 400 });
  }

  if (!isValidUsername(body?.username)) {
    return NextResponse.json({ available: false, invalid: true });
  }

  const result = await resolveUsernameUserId(body.username);
  if (result.unavailable || result.error) {
    return NextResponse.json({ available: false, unavailable: true }, { status: 503 });
  }

  return NextResponse.json({ available: !result.userId });
}
