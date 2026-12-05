import { NextResponse } from 'next/server';
import { fetchWithTimeout } from '@/lib/book-search/providers/http';
import { buildDiscoverQueries, parseDiscoverParams, shapeDiscoverSections } from '@/lib/discover';
import { createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

// Shelf rows for the Discover page, all from Open Library (free, no key). Every row is one
// request, run in parallel with a short limit; a slow or failed row is simply left out.
// Upstream answers sit in the data cache for an hour and the whole answer in Vercel's CDN
// (keyed by the full URL), so a reader opening Discover again costs no upstream request.
// Only the chip and author/series names from the reader's library are sent, never who they are.
const userAgent = `LiquidBookshelf/3.0 (https://github.com/MrKatsuragi/liquid-bookshelf; ${process.env.OPEN_LIBRARY_CONTACT || 'contact via GitHub'})`;
// Open Library often takes several seconds; once a row is in the data cache it is instant.
const rowTimeoutMs = 6000;
const perIp = createRateLimiter({ limit: 30, windowMs: 60 * 1000 });

async function fetchRow({ id, url }) {
  const response = await fetchWithTimeout(url, { timeoutMs: rowTimeoutMs, cacheSeconds: 3600, headers: { Accept: 'application/json', 'User-Agent': userAgent } });
  return { id, data: response.ok ? await response.json() : null };
}

export async function GET(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const params = parseDiscoverParams(new URL(request.url).searchParams);
  const queries = buildDiscoverQueries(params);
  const settled = await Promise.allSettled(queries.map(fetchRow));
  const sections = shapeDiscoverSections(settled.map((result, index) => result.status === 'fulfilled' ? result.value : { id: queries[index].id, data: null }));
  // Only a complete answer stays in the CDN for an hour; with rows missing (Open Library slow or
  // down) it is kept for a minute, and an empty one not at all.
  const complete = settled.every((result) => result.status === 'fulfilled' && result.value.data);
  return NextResponse.json({ sections }, {
    headers: { 'Cache-Control': !sections.length ? 'no-store' : complete ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'public, s-maxage=60' },
  });
}
