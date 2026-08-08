import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { withSupabaseCookieCleanup } from './cookies';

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
          responseHeaders?.forEach((value, key) => {
            response.headers.set(key, value);
          });
          cleanedCookies.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  await supabase.auth.getClaims();
  return response;
}
