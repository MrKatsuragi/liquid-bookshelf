import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { optimizeImportedCover } from '@/lib/server/optimize-cover';
import { withSupabaseCookieCleanup } from '@/lib/supabase/cookies';
import {
  BOOK_COVER_BUCKET,
  CoverImportError,
  buildCoverStoragePath,
  fetchTrustedCover,
  isUuid,
} from '@/lib/server/cover-import';
import { createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

// Each import downloads and re-encodes an image, so it has the tightest limit.
const perIp = createRateLimiter({ limit: 30, windowMs: 60 * 1000 });

export async function POST(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const cookiesToSet = [];
  const respond = (body, status) => {
    const response = NextResponse.json(body, { status });
    cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    return response;
  };

  let body;
  try {
    body = await request.json();
  } catch {
    return respond({ error: 'Invalid request.' }, 400);
  }

  const bookId = String(body?.bookId || '');
  const externalCoverUrl = String(body?.externalCoverUrl || '').trim();
  if (!isUuid(bookId) || !externalCoverUrl || externalCoverUrl.length > 2048) {
    return respond({ error: 'Invalid cover import request.' }, 400);
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(newCookies) {
          cookiesToSet.push(...withSupabaseCookieCleanup(request, newCookies));
        },
      },
    },
  );

  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return respond({ error: 'Your session has expired.' }, 401);

  const { data: book, error: bookError } = await supabase
    .from('books')
    .select('id, user_id')
    .eq('id', bookId)
    .maybeSingle();
  if (bookError) return respond({ error: 'The book could not be found.' }, 404);
  if (!book || book.user_id !== user.id) return respond({ error: 'The book could not be found.' }, 404);

  let imported;
  try {
    imported = await optimizeImportedCover(await fetchTrustedCover(externalCoverUrl));
  } catch (error) {
    const message = error instanceof CoverImportError ? error.message : 'The cover could not be backed up.';
    return respond({ error: message }, 422);
  }

  const coverPath = buildCoverStoragePath({
    userId: user.id,
    bookId,
    sourceUrl: imported.sourceUrl,
    extension: imported.extension,
  });
  const { error: uploadError } = await supabase.storage.from(BOOK_COVER_BUCKET).upload(coverPath, imported.body, {
    contentType: imported.contentType,
    cacheControl: '31536000',
    upsert: true,
  });
  if (uploadError) return respond({ error: 'The cover could not be saved.' }, 502);

  const { data: updatedBook, error: updateError } = await supabase
    .from('books')
    .update({ cover_path: coverPath })
    .eq('id', bookId)
    .eq('user_id', user.id)
    .select('id, cover_path, cover_url')
    .single();
  if (updateError || !updatedBook) {
    await supabase.storage.from(BOOK_COVER_BUCKET).remove([coverPath]);
    return respond({ error: 'The book cover backup could not be completed.' }, 502);
  }

  return respond({ coverPath: updatedBook.cover_path, coverUrl: updatedBook.cover_url || null }, 200);
}
