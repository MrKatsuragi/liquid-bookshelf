import { NextResponse } from 'next/server';
import { pickHotTopic } from '@/lib/hot-topics';
import { fetchWithTimeout } from '@/lib/book-search/providers/http';

export const runtime = 'nodejs';

// One newly released book per language (English, Turkish, German) for the discovery feed:
// Google Books' newest fiction, released within the last month, with a cover. Picked per UTC
// day and cached for the day, so the whole site costs a few Google requests daily.
const queries = { en: ['subject:fiction'], tr: ['subject:fiction', 'roman'], de: ['subject:fiction', 'roman'] };

export async function GET() {
  const today = new Date();
  const dateKey = today.toISOString().slice(0, 10);
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  const books = [];
  for (const [language, terms] of Object.entries(queries)) {
    for (const q of terms) {
      const params = new URLSearchParams({ q, orderBy: 'newest', langRestrict: language, printType: 'books', maxResults: '40' });
      if (apiKey) params.set('key', apiKey);
      try {
        const response = await fetchWithTimeout(`https://www.googleapis.com/books/v1/volumes?${params}`, { timeoutMs: 3500, cacheSeconds: 86400 });
        if (!response.ok) continue;
        const book = pickHotTopic((await response.json()).items || [], { language, today, dateKey });
        if (book) { books.push(book); break; }
      } catch { /* Try the next query; a missing language simply leaves the feed shorter. */ }
    }
  }
  return NextResponse.json({ dateKey, books }, { headers: { 'Cache-Control': books.length ? 'public, s-maxage=43200, stale-while-revalidate=86400' : 'no-store' } });
}
