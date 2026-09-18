import { NextResponse } from 'next/server';
import {
  authenticateUsername,
  genericAuthError,
  isValidUsername,
} from '@/lib/server/username-auth';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  const username = body?.username;
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!isValidUsername(username) || !password) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  let session;
  try { session = await authenticateUsername(username, password); }
  catch { return NextResponse.json({ error: "Couldn't sign you in right now. Please try again." }, { status: 503 }); }
  if (!session) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  return NextResponse.json({ session });
}
