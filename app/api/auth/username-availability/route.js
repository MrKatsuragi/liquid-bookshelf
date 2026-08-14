import { NextResponse } from 'next/server';
import { isValidUsername, resolveUsernameUserId } from '@/lib/server/username-auth';

export async function POST(request) {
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
