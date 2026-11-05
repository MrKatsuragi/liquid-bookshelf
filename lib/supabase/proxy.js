import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { withSupabaseCookieCleanup } from './cookies';
import { requiresSignIn } from './signed-in-api';

export async function updateSession(request) {
  let response = NextResponse.next({ request });

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, responseHeaders) {
          const cleanedCookies = withSupabaseCookieCleanup(request, cookiesToSet);
          cleanedCookies.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          copyResponseHeaders(response, responseHeaders);
          cleanedCookies.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  // Some APIs need a signed-in reader (see signed-in-api.js). Local runs (no VERCEL env)
  // stay open for the search benchmarks and browser harnesses.
  if (process.env.VERCEL && !data?.claims && requiresSignIn(request.nextUrl.pathname)) {
    return NextResponse.json({ error: 'Please sign in again.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  return response;
}

function copyResponseHeaders(response, responseHeaders) {
  if (!responseHeaders) return;

  if (responseHeaders instanceof Headers) {
    responseHeaders.forEach((value, key) => {
      response.headers.set(key, value);
    });
    return;
  }

  if (typeof responseHeaders === 'object') {
    Object.entries(responseHeaders).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      response.headers.set(key, String(value));
    });
  }
}
