import { NextResponse } from 'next/server';
import { findGoogleBooksCover } from '@/lib/book-search/google-cover';
import { isbnParts } from '@/lib/book-search/isbn';
import { normalizeSearchText } from '@/lib/book-search/text';
import { capMap, createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const successCache = new Map();
const inFlight = new Map();
const successTtl = 7 * 24 * 60 * 60 * 1000;
const perIp = createRateLimiter({ limit: 90, windowMs: 60 * 1000 });

export async function GET(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const { searchParams } = new URL(request.url);
  const title = searchParams.get('title')?.trim().slice(0, 200) || '';
  const author = searchParams.get('author')?.trim().slice(0, 200) || '';
  const isbn13 = isbnParts(searchParams.get('isbn13') || '').isbn13;
  const isbn10 = isbnParts(searchParams.get('isbn10') || '').isbn10;
  const cacheKey = buildCacheKey({ title, author, isbn13, isbn10 });

  if (!cacheKey) return jsonCover({ cover: null, status: 'not-enough-data' });
  const cached = successCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < successTtl) {
    return jsonCover({ cover: cached.cover, cached: true });
  }

  if (!inFlight.has(cacheKey)) {
    inFlight.set(cacheKey, findGoogleBooksCover({ title, author, isbn13, isbn10 })
      .then((cover) => {
        if (cover?.url) {
          successCache.set(cacheKey, { cover, createdAt: Date.now() });
          capMap(successCache, 1000);
        }
        return cover;
      })
      .finally(() => inFlight.delete(cacheKey)));
  }

  const cover = await inFlight.get(cacheKey);
  return jsonCover({ cover: cover || null, cached: false });
}

function jsonCover(payload) {
  const response = NextResponse.json(payload);
  response.headers.set('cache-control', 'no-store');
  return response;
}

function buildCacheKey({ title, author, isbn13, isbn10 }) {
  if (isbn13 || isbn10) return `cover:v1:isbn:${isbn13 || isbn10}`;
  const normalizedTitle = normalizeSearchText(title);
  if (!normalizedTitle) return '';
  return `cover:v1:title:${normalizedTitle}|author:${normalizeSearchText(author)}`;
}
