import { NextResponse } from 'next/server';
import { classifyCoverFailure, coverHost, redactCoverUrl, summarizeCoverDiagnostics } from '@/lib/cover-diagnostic';
import { normalizeIsbn } from '@/lib/book-search/isbn';
import { googleBooksProvider } from '@/lib/book-search/providers/google-books';
import { openLibraryProvider } from '@/lib/book-search/providers/open-library';

export const runtime = 'nodejs';
const maxBooks = 400;

export async function POST(request) {
  if (process.env.NODE_ENV !== 'development' && process.env.VERCEL_ENV !== 'preview') return NextResponse.json({ error: 'Not found' }, { status: 404 });
  let payload;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: 'Invalid diagnostic payload.' }, { status: 400 }); }
  const books = Array.isArray(payload?.books) ? payload.books.slice(0, maxBooks).map(sanitizeBook) : [];
  const entries = await mapWithConcurrency(books, 4, diagnoseBook);
  return NextResponse.json({ auditedAt: new Date().toISOString(), sampleSize: entries.length, summary: summarizeCoverDiagnostics(entries), entries }, { headers: { 'cache-control': 'no-store' } });
}

function sanitizeBook(book = {}) {
  return { id: String(book.id || '').slice(0, 100), title: String(book.title || '').slice(0, 240), author: String(book.author || '').slice(0, 240), isbn: String(book.isbn || '').slice(0, 32), cover_url: String(book.cover_url || '').slice(0, 4000), cover_path: String(book.cover_path || '').slice(0, 400) };
}

async function diagnoseBook(book) {
  const hasCoverReference = Boolean(book.cover_url.trim() || book.cover_path.trim());
  const probe = book.cover_url ? await probeCoverUrl(book.cover_url) : null;
  const normalizedIsbn = normalizeIsbn(book.isbn);
  const shouldCheckProviders = Boolean(normalizedIsbn) && (!hasCoverReference || probe?.requestFailed || probe?.status === 404 || probe?.status === 403);
  const providers = shouldCheckProviders ? await lookupProviderCovers(normalizedIsbn) : { google: null, openLibrary: null };
  return { bookId: book.id, title: book.title, author: book.author, isbn: normalizedIsbn, hasStoredCover: hasCoverReference, storedCoverUrl: redactCoverUrl(book.cover_url), sourceHost: coverHost(book.cover_url), hasStoragePath: Boolean(book.cover_path), httpStatus: probe?.status || 0, contentType: probe?.contentType || '', contentLength: probe?.contentLength || '', redirected: Boolean(probe?.redirected), directLoadable: Boolean(probe?.isImage), requestError: probe?.error || '', nextImageLoadable: null, nextImageInvolved: false, googleBooksMatch: providers.google, openLibraryMatch: providers.openLibrary, failureCode: classifyCoverFailure({ book, probe, ...providers }) };
}

async function probeCoverUrl(value) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return { requestFailed: true };
    const response = await fetch(url, { method: 'GET', redirect: 'manual', headers: { Accept: 'image/*', Range: 'bytes=0-0' }, signal: AbortSignal.timeout(8000) });
    const contentType = response.headers.get('content-type') || '';
    const contentLength = response.headers.get('content-length') || '';
    if (response.body?.cancel) {
      try { await response.body.cancel(); } catch { /* preserve the HTTP result for diagnostics */ }
    }
    return { status: response.status, contentType, contentLength, redirected: response.status >= 300 && response.status < 400, isImage: response.status >= 200 && response.status < 300 && contentType.toLowerCase().startsWith('image/') };
  } catch (error) { return { requestFailed: true, error: error?.name || 'request failed' }; }
}

async function lookupProviderCovers(isbn) {
  const context = { query: `isbn:${isbn}`, variants: [`isbn:${isbn}`], providerVariants: [`isbn:${isbn}`], mode: 'fast', uiLocale: 'en', intent: null };
  const [googleResult, openLibraryResult] = await Promise.allSettled([googleBooksProvider.lookupISBN(isbn, context), openLibraryProvider.lookupISBN(isbn, context)]);
  return { google: compactProviderMatch(googleResult.status === 'fulfilled' ? googleResult.value : null, isbn), openLibrary: compactProviderMatch(openLibraryResult.status === 'fulfilled' ? openLibraryResult.value : null, isbn) };
}

function compactProviderMatch(result, isbn) {
  const records = Array.isArray(result?.records) ? result.records : [];
  const match = records.find((record) => record.isbn === isbn || record.isbn13 === isbn || record.isbn10 === isbn);
  return { provider: result?.provider || '', found: Boolean(match), coverAvailable: Boolean(match?.coverUrl), coverHost: coverHost(match?.coverUrl || ''), title: match?.title || '', author: match?.author || '', publisher: match?.publisher || '', language: match?.language || '', year: match?.publicationYear || '', status: result?.status || 0, error: result?.error || '' };
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function consume() { while (nextIndex < items.length) { const index = nextIndex; nextIndex += 1; results[index] = await worker(items[index]); } }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, consume));
  return results;
}
