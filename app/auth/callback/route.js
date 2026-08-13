import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { withSupabaseCookieCleanup } from '@/lib/supabase/cookies';

export async function GET(request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const requestedNext = requestUrl.searchParams.get('next');
  const next = requestedNext && requestedNext.startsWith('/') && !requestedNext.startsWith('//')
    ? requestedNext
    : '/';
  const redirectTo = new URL(next, requestUrl.origin);
  const providerError = requestUrl.searchParams.get('error');
  if (providerError) {
    redirectTo.searchParams.set('auth_error', 'oauth_failed');
    return NextResponse.redirect(redirectTo);
  }
  const response = NextResponse.redirect(redirectTo);

  if (!code) {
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
        setAll(cookiesToSet) {
          withSupabaseCookieCleanup(request, cookiesToSet).forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const errorRedirect = new URL(next, requestUrl.origin);
    errorRedirect.searchParams.set('auth_error', 'oauth_failed');
    return NextResponse.redirect(errorRedirect, { headers: response.headers });
  }
  return response;
}
