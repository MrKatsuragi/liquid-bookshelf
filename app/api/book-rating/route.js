import { NextResponse } from 'next/server';
import { isValidIsbn, normalizeIsbn } from '@/lib/book-search/isbn';
import { fetchWithTimeout } from '@/lib/book-search/providers/http';
import { googleRating } from '@/lib/google-rating';
import { createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const perIp = createRateLimiter({ limit: 60, windowMs: 60 * 1000 });

// Google Books' public average rating for one edition. Ratings change slowly, so both the
// upstream fetch and this response are cached for a day: a popular book costs one Google
// request per day, not one per reader.
export async function GET(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const isbn = normalizeIsbn(new URL(request.url).searchParams.get('isbn') || '');
  if (!isValidIsbn(isbn)) return NextResponse.json({ error: 'Enter a valid ISBN.' }, { status: 400 });
  const params = new URLSearchParams({ q: `isbn:${isbn}`, maxResults: '5', fields: 'items(volumeInfo(averageRating,ratingsCount))' });
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) params.set('key', apiKey);
  try {
    const response = await fetchWithTimeout(`https://www.googleapis.com/books/v1/volumes?${params}`, { timeoutMs: 3200, cacheSeconds: 86400 });
    if (!response.ok) return NextResponse.json({ average: null, count: 0, unavailable: true }, { headers: { 'Cache-Control': 'no-store' } });
    return NextResponse.json(googleRating(await response.json()), { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } });
  } catch {
    return NextResponse.json({ average: null, count: 0, unavailable: true }, { headers: { 'Cache-Control': 'no-store' } });
  }
}

