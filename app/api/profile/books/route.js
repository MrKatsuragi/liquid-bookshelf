import { socialSession } from '@/lib/server/social-session';
import { isProfileHandle, isProfileUuid, profileCursor } from '@/lib/profile/view';

export const runtime = 'nodejs';
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });

// The next page of a profile's library. The RPC decides who may see it.
export async function GET(request) {
  const url = new URL(request.url);
  const handle = url.searchParams.get('u'), before = url.searchParams.get('before'), beforeId = url.searchParams.get('beforeId');
  if (!isProfileHandle(handle) || Boolean(before) !== Boolean(beforeId) || (beforeId && !isProfileUuid(beforeId)) || (before && Number.isNaN(Date.parse(before)))) return json({ error: 'Invalid request.' }, 400);
  const { client } = await socialSession();
  if (!client) return json({ error: 'Profiles are unavailable.' }, 503);
  const result = await client.rpc('reader_profile_books', { handle, before_created: before || null, before_id: beforeId || null });
  if (result.error) return json({ error: 'Library unavailable.' }, result.error.code === '42501' ? 403 : 503);
  const books = Array.isArray(result.data) ? result.data : [];
  return json({ books, next: profileCursor(books) });
}
