import { NextResponse } from 'next/server';
import {
  createAuthClient,
  createServiceAdminClient,
  genericAuthError,
  isValidUsername,
  resolveUsernameUserId,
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

  const resolved = await resolveUsernameUserId(username);
  if (resolved.unavailable || resolved.error || !resolved.userId) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  const admin = createServiceAdminClient();
  const auth = createAuthClient();
  if (!admin || !auth) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(resolved.userId);
  const resolvedEmail = userData?.user?.email;
  if (userError || !resolvedEmail) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  const { data, error } = await auth.auth.signInWithPassword({
    email: resolvedEmail,
    password,
  });
  if (error || !data.session) {
    return NextResponse.json({ error: genericAuthError }, { status: 401 });
  }

  return NextResponse.json({ session: data.session });
}
