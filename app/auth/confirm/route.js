import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { withSupabaseCookieCleanup } from '@/lib/supabase/cookies';

const otpTypes = new Set(['email', 'recovery', 'invite', 'email_change', 'magiclink', 'signup']);

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function cleanOtpType(type) {
  if (!type) {
    return 'email';
  }

  if (type === 'signup') {
    return 'email';
  }

  return otpTypes.has(type) ? type : null;
}

function renderConfirmPage({ appUrl, status, title, message, detail = '', redirect = false }) {
  const isSuccess = status === 'success';
  const accent = isSuccess ? '#6ee7b7' : '#fca5a5';
  const badgeBackground = isSuccess ? 'rgba(110, 231, 183, 0.18)' : 'rgba(252, 165, 165, 0.18)';
  const safeAppUrl = escapeHtml(appUrl);
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeDetail = escapeHtml(detail);
  const redirectMarkup = redirect
    ? `<meta http-equiv="refresh" content="3;url=${safeAppUrl}">
    <script>
      window.setTimeout(function () {
        window.location.assign(${JSON.stringify(appUrl)});
      }, 2600);
    </script>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle} | Liquid Bookshelf</title>
    ${redirectMarkup}
    <style>
      :root {
        color-scheme: dark;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #07140f;
        color: #f8fafc;
      }

      * {
        box-sizing: border-box;
      }

      body {
        min-height: 100dvh;
        margin: 0;
        display: grid;
        place-items: center;
        padding: max(24px, env(safe-area-inset-top)) 18px max(24px, env(safe-area-inset-bottom));
        background:
          radial-gradient(circle at 20% 12%, rgba(110, 231, 183, 0.24), transparent 28rem),
          radial-gradient(circle at 86% 18%, rgba(125, 211, 252, 0.20), transparent 26rem),
          linear-gradient(145deg, #07140f 0%, #0f172a 58%, #111827 100%);
      }

      main {
        width: min(100%, 520px);
        padding: 30px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        border-radius: 28px;
        background: linear-gradient(160deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.08));
        box-shadow: 0 24px 80px rgba(0, 0, 0, 0.34);
        backdrop-filter: blur(24px) saturate(150%);
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 28px;
        font-weight: 800;
        letter-spacing: 0;
      }

      .logo {
        width: 42px;
        height: 42px;
        border-radius: 14px;
        filter: drop-shadow(0 10px 18px rgba(0, 0, 0, 0.2));
      }

      .badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 34px;
        padding: 7px 12px;
        border-radius: 999px;
        background: ${badgeBackground};
        color: ${accent};
        font-weight: 800;
        font-size: 0.82rem;
        text-transform: uppercase;
      }

      h1 {
        margin: 18px 0 10px;
        font-size: clamp(2rem, 8vw, 3.2rem);
        line-height: 1;
        letter-spacing: 0;
      }

      p {
        margin: 0;
        color: rgba(248, 250, 252, 0.74);
        font-size: 1rem;
        line-height: 1.65;
      }

      .detail {
        margin-top: 14px;
        color: rgba(248, 250, 252, 0.56);
        font-size: 0.92rem;
      }

      a {
        display: inline-flex;
        justify-content: center;
        align-items: center;
        min-height: 46px;
        margin-top: 26px;
        padding: 0 18px;
        border-radius: 999px;
        color: #06120d;
        background: #e7fff4;
        font-weight: 800;
        text-decoration: none;
      }

      @media (max-width: 540px) {
        main {
          padding: 24px;
          border-radius: 22px;
        }
      }
    </style>
  </head>
  <body>
    <main>
      <div class="brand">
        <img class="logo" src="/liquid-bookshelf-logo.png" alt="" aria-hidden="true">
        <span>Liquid Bookshelf</span>
      </div>
      <div class="badge">${isSuccess ? 'Confirmed' : 'Needs attention'}</div>
      <h1>${safeTitle}</h1>
      <p>${safeMessage}</p>
      ${detail ? `<p class="detail">${safeDetail}</p>` : ''}
      <a href="${safeAppUrl}">Return to Liquid Bookshelf</a>
    </main>
  </body>
</html>`;
}

// The sign-in methods (amr) in a fresh access token, which Supabase just issued.
function signedInBy(accessToken) {
  try {
    const payload = JSON.parse(Buffer.from(String(accessToken).split('.')[1], 'base64url').toString('utf8'));
    return (payload.amr || []).map((entry) => entry?.method);
  } catch {
    return [];
  }
}

function htmlResponse(body, status = 200, cookiesToSet = []) {
  const response = new NextResponse(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

  cookiesToSet.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });

  return response;
}

export async function GET(request) {
  const requestUrl = new URL(request.url);
  const appUrl = requestUrl.origin;
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const code = requestUrl.searchParams.get('code');
  const type = cleanOtpType(requestUrl.searchParams.get('type'));
  const linkError =
    requestUrl.searchParams.get('error_description') || requestUrl.searchParams.get('error');

  if (linkError) {
    return htmlResponse(
      renderConfirmPage({
        appUrl,
        status: 'error',
        title: 'Confirmation failed',
        message: 'Supabase could not confirm this email link.',
        detail: linkError,
      }),
      400,
    );
  }

  if ((!tokenHash && !code) || !type) {
    return htmlResponse(
      renderConfirmPage({
        appUrl,
        status: 'error',
        title: 'Invalid confirmation link',
        message: 'This email confirmation link is missing required information.',
        detail: 'Please request a fresh confirmation email from the Liquid Bookshelf sign-in screen.',
      }),
      400,
    );
  }

  const cookiesToSet = [];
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

  const { data: verified, error } = tokenHash
    ? await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type,
      })
    : await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return htmlResponse(
      renderConfirmPage({
        appUrl,
        status: 'error',
        title: 'Confirmation link expired',
        message: 'This confirmation link is invalid or has already expired.',
        detail: 'Please return to Liquid Bookshelf and sign up again, or request a new confirmation email.',
      }),
      400,
      cookiesToSet,
    );
  }

  // A password-reset link signs the reader in for the recovery; send them straight to the
  // app's new-password screen instead of the confirmation page.
  const recovery = type === 'recovery' || signedInBy(verified?.session?.access_token).includes('recovery');
  if (recovery) {
    const response = NextResponse.redirect(new URL('/?reset-password=1', appUrl));
    response.headers.set('cache-control', 'no-store');
    cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    return response;
  }

  return htmlResponse(
    renderConfirmPage({
      appUrl,
      status: 'success',
      title: 'Email confirmed',
      message: 'Your Liquid Bookshelf account is ready. You will be sent back to your library in a moment.',
      redirect: true,
    }),
    200,
    cookiesToSet,
  );
}
