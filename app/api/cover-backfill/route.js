import { createClient } from '@supabase/supabase-js';
import { dnbProvider } from '@/lib/book-search/providers/dnb';
import { googleBooksProvider } from '@/lib/book-search/providers/google-books';
import { openLibraryProvider } from '@/lib/book-search/providers/open-library';
import { isEligibleCoverlessBook, resolveBackfillCover, summarizeBackfill, BACKFILL_FAILURE_CODES } from '@/lib/cover-backfill';

export const runtime = 'nodejs';

const maxBatchSize = 10;
const previewConfirmation = 'LIQUID_BOOKSHELF_PREVIEW_SAMPLE';
const providers = [openLibraryProvider, dnbProvider, googleBooksProvider];

export async function POST(request) {
  if (!isBackfillEndpointEnabled(request)) return jsonError('Not found', 404);

  const payload = await readJson(request);
  if (!payload) return jsonError('Invalid backfill payload.', 400);

  const mode = payload.mode === 'apply' ? 'apply' : 'dry-run';
  const limit = Math.min(maxBatchSize, Math.max(1, Number(payload.limit) || 5));
  if (mode === 'apply' && (
    process.env.COVER_BACKFILL_APPLY_ENABLED !== '1'
    || payload.confirmation !== previewConfirmation
  )) {
    return jsonError('Apply mode is disabled until the Preview sample is explicitly approved.', 403);
  }

  const supabase = serviceClient();
  if (!supabase) return jsonError('Server-side Supabase credentials are not configured.', 503);

  const { data: books, count, error } = await supabase
    .from('books')
    .select('id,title,author,isbn,language,publisher,publication_year,cover_url,cover_path', { count: 'exact' })
    .or('cover_url.is.null,cover_url.eq.')
    .or('cover_path.is.null,cover_path.eq.')
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) return jsonError('Could not load eligible books.', 500);

  const providerState = {};
  const results = [];
  for (const book of (books || []).filter(isEligibleCoverlessBook)) {
    const resolution = await resolveBackfillCover(book, { providers, providerState });
    const result = {
      id: book.id,
      title: book.title,
      isbn: book.isbn || '',
      matchType: resolution.matchType,
      proposedCover: resolution.candidate?.coverUrl || '',
      source: resolution.candidate?.source || '',
      failureCode: resolution.failureCode,
      outcomes: resolution.outcomes,
    };

    if (mode === 'apply' && resolution.candidate) {
      const { data: updated, error: updateError } = await supabase
        .from('books')
        .update({ cover_url: resolution.candidate.coverUrl })
        .eq('id', book.id)
        .or('cover_url.is.null,cover_url.eq.')
        .or('cover_path.is.null,cover_path.eq.')
        .select('id,cover_url,cover_path')
        .maybeSingle();
      if (updateError) {
        result.failureCode = updateError.code || BACKFILL_FAILURE_CODES.PROVIDER_FAILURE;
        result.applyError = 'guarded update failed';
      } else if (!updated) {
        result.failureCode = BACKFILL_FAILURE_CODES.CONCURRENTLY_REPAIRED;
      } else {
        result.applied = true;
      }
    }
    results.push(result);
  }

  return Response.json({
    mode,
    dryRun: mode !== 'apply',
    eligibleTotal: count || 0,
    processed: results.length,
    summary: summarizeBackfill(results),
    results,
  }, { headers: { 'cache-control': 'no-store' } });
}

function isBackfillEndpointEnabled(request) {
  const previewOnly = process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview';
  const configured = process.env.COVER_BACKFILL_ENABLED === '1' && process.env.COVER_BACKFILL_TOKEN;
  const supplied = request.headers.get('x-cover-backfill-token') || '';
  return Boolean(previewOnly && configured && supplied === process.env.COVER_BACKFILL_TOKEN);
}

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function jsonError(message, status) {
  return Response.json({ error: message }, { status, headers: { 'cache-control': 'no-store' } });
}
