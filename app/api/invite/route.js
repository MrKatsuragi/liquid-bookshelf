import { NextResponse } from 'next/server';
import { socialSession } from '@/lib/server/social-session';
import { socialAssetAdmin } from '@/lib/server/social-assets';
import { resolveSupabaseServerSecret } from '@/lib/server/username-auth';
import { createRateLimiter } from '@/lib/server/rate-limit';
import { socialBackendEnabled } from '@/lib/social/request';
import { createInviteToken, readInviteToken } from '@/lib/social/invite';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET: your invite link. POST { token }: become friends with the reader who made it.
// The friendship is written with the server key because neither reader "accepts" a request
// here; the signed token is the inviter's consent and the signed-in visitor's POST is theirs.
const perUser = createRateLimiter({ limit: 10, windowMs: 10 * 60 * 1000 });
const json = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function secret() {
  return process.env.FRIEND_INVITE_SECRET || resolveSupabaseServerSecret();
}

async function signedIn(request) {
  const url = new URL(request.url);
  if (!socialBackendEnabled(process.env, url.hostname)) return { error: json({ error: 'Friends are not available.' }, 503) };
  if (request.method === 'POST' && request.headers.get('origin') !== url.origin) return { error: json({ error: 'Request denied.' }, 403) };
  const { user } = await socialSession();
  if (!user) return { error: json({ error: 'Sign in required.' }, 401) };
  return { user, url };
}

export async function GET(request) {
  const { user, url, error } = await signedIn(request);
  if (error) return error;
  if (!secret()) return json({ error: 'Invites are not available.' }, 503);
  return json({ url: `${url.origin}/?invite=${encodeURIComponent(createInviteToken(user.id, secret()))}` });
}

export async function POST(request) {
  const { user, error } = await signedIn(request);
  if (error) return error;
  if (perUser.hit(user.id)) return json({ error: 'Please try again later.' }, 429);
  let token = '';
  try { token = (await request.json())?.token; } catch { /* empty body */ }
  const inviterId = readInviteToken(token, secret());
  if (!inviterId) return json({ error: 'expired' }, 400);
  if (inviterId === user.id) return json({ result: 'self' });
  const admin = socialAssetAdmin();
  if (!admin) return json({ error: 'Invites are not available.' }, 503);

  const profiles = await admin.from('profiles').select('user_id,username').in('user_id', [inviterId, user.id]);
  if (profiles.error) return json({ error: 'Please try again later.' }, 503);
  const inviter = profiles.data.find((row) => row.user_id === inviterId);
  const visitor = profiles.data.find((row) => row.user_id === user.id);
  if (!inviter?.username?.trim()) return json({ error: 'expired' }, 400);
  // The visitor finishes setting up their account (username) first; the app keeps the link.
  if (!visitor?.username?.trim()) return json({ error: 'profile' }, 409);

  const pair = `and(requester_user_id.eq.${inviterId},recipient_user_id.eq.${user.id}),and(requester_user_id.eq.${user.id},recipient_user_id.eq.${inviterId})`;
  const findPair = () => admin.from('friendships').select('id,status').or(pair).maybeSingle();
  let found = await findPair();
  if (found.error) return json({ error: 'Please try again later.' }, 503);
  const acceptedAt = new Date().toISOString();
  if (!found.data) {
    const inserted = await admin.from('friendships').insert({ requester_user_id: inviterId, recipient_user_id: user.id, status: 'accepted', accepted_at: acceptedAt });
    // A request between the two may have been created at the same moment: accept that one.
    if (inserted.error) {
      found = await findPair();
      if (!found.data) return json({ error: 'Please try again later.' }, 503);
    }
  }
  if (found.data?.status === 'pending') {
    const updated = await admin.from('friendships').update({ status: 'accepted', accepted_at: acceptedAt }).eq('id', found.data.id).eq('status', 'pending');
    if (updated.error) return json({ error: 'Please try again later.' }, 503);
  }
  // New friendships start with libraries shared both ways, as accepting a request does; an
  // existing choice is kept.
  await admin.from('library_shares').upsert([
    { owner_user_id: inviterId, friend_user_id: user.id, visible: true },
    { owner_user_id: user.id, friend_user_id: inviterId, visible: true },
  ], { onConflict: 'owner_user_id,friend_user_id', ignoreDuplicates: true }).then(() => {}, () => {});
  return json({ result: 'friends', username: inviter.username });
}
