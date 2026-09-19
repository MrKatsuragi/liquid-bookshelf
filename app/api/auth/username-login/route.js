import { NextResponse } from 'next/server';
import {
  authenticateUsernameRequest,
  genericAuthError,
} from '@/lib/server/username-auth';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  const result = await authenticateUsernameRequest(body);
  return NextResponse.json(result.body, { status: result.status });
}
