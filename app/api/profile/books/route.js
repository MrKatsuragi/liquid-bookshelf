import { privateJson as json } from '@/lib/server/private-json';
import { createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';
import { socialSession } from '@/lib/server/social-session';
import { isProfileHandle, profileLibraryQuery, profileNextOffset } from '@/lib/profile/view';

export const runtime = 'nodejs';
// Anyone can open a public profile, so one address can't hammer the database through it.
const perIp = createRateLimiter({ limit: 60, windowMs: 60 * 1000 });

// A page of a profile's library with its filters. The RPC decides who may see it.
export async function GET(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const url = new URL(request.url);
  const handle = url.searchParams.get('u');
  if (!isProfileHandle(handle)) return json({ error: 'Invalid request.' }, 400);
  const query = profileLibraryQuery({ read: url.searchParams.get('read'), q: url.searchParams.get('q'), sort: url.searchParams.get('sort'), offset: Number(url.searchParams.get('offset') || 0) });
  const { client } = await socialSession();
  if (!client) return json({ error: 'Profiles are unavailable.' }, 503);
  const result = await client.rpc('reader_profile_books', { handle, ...query });
  if (result.error) return json({ error: 'Library unavailable.' }, result.error.code === '42501' ? 403 : 503);
  const books = Array.isArray(result.data) ? result.data : [];
  return json({ books, next: profileNextOffset(books, query.page_offset) });
}
