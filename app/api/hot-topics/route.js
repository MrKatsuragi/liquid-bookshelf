import { NextResponse } from 'next/server';
import { pickHotTopic, pickOpenLibraryHot } from '@/lib/hot-topics';
import { fetchWithTimeout } from '@/lib/book-search/providers/http';

export const runtime = 'nodejs';

// One popular new book per language for the discovery feed, picked per UTC day and cached
// for the day (a few upstream requests per day for the whole site).
// - English and German: Open Library's most-wanted books first published this year or last,
//   shown as the edition in that language. German and Turkish skip works that also have an
//   English edition, so the pick is a German (or Turkish) book, not a translated bestseller.
// - Turkish: Open Library knows few new Turkish books, so Google Books' newest Turkish
//   releases come first, with Open Library as the fallback.
const userAgent = `LiquidBookshelf/3.0 (https://github.com/MrKatsuragi/liquid-bookshelf; ${process.env.OPEN_LIBRARY_CONTACT || 'contact via GitHub'})`;
const openLibraryLanguages = { en: 'eng', de: 'ger', tr: 'tur' };

async function openLibraryHot(language, year, dateKey) {
  const params = new URLSearchParams({
    q: `language:${openLibraryLanguages[language]}${language === 'en' ? '' : ' -language:eng'} first_publish_year:[${year - 1} TO ${year}]`,
    sort: 'readinglog',
    lang: language,
    limit: '12',
    fields: 'key,title,author_name,first_publish_year,cover_i,editions,editions.title,editions.language,editions.cover_i,editions.isbn,editions.publisher',
  });
  const response = await fetchWithTimeout(`https://openlibrary.org/search.json?${params}`, { timeoutMs: 6000, cacheSeconds: 86400, headers: { Accept: 'application/json', 'User-Agent': userAgent } });
  return response.ok ? pickOpenLibraryHot((await response.json()).docs || [], { language, dateKey }) : null;
}

async function googleHot(language, year, today, dateKey) {
  for (const q of [`${year}`, `roman ${year}`]) {
    const params = new URLSearchParams({ q, orderBy: 'newest', langRestrict: language, printType: 'books', maxResults: '40' });
    const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
    if (apiKey) params.set('key', apiKey);
    const response = await fetchWithTimeout(`https://www.googleapis.com/books/v1/volumes?${params}`, { timeoutMs: 3500, cacheSeconds: 86400 });
    if (!response.ok) continue;
    const book = pickHotTopic((await response.json()).items || [], { language, today, dateKey });
    if (book) return book;
  }
  return null;
}

export async function GET() {
  const today = new Date();
  const dateKey = today.toISOString().slice(0, 10), year = today.getUTCFullYear();
  const settled = await Promise.allSettled([openLibraryHot('en', year, dateKey), googleHot('tr', year, today, dateKey).then((book) => book || openLibraryHot('tr', year, dateKey)), openLibraryHot('de', year, dateKey)]);
  const books = settled.map((result) => result.status === 'fulfilled' ? result.value : null).filter(Boolean);
  return NextResponse.json({ dateKey, books }, { headers: { 'Cache-Control': books.length ? 'public, s-maxage=43200, stale-while-revalidate=86400' : 'no-store' } });
}
