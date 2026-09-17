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

  const session = await authenticateUsername(username, password);
  if (!session) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  return NextResponse.json({ session });
}
