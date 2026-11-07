import { socialSession } from '@/lib/server/social-session';
import { isProfileHandle, profileLibraryQuery, profileNextOffset } from '@/lib/profile/view';

export const runtime = 'nodejs';
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });

// A page of a profile's library with its filters. The RPC decides who may see it.
export async function GET(request) {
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
