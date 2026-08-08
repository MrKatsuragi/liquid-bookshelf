const authCookiePattern = /^(.*-auth-token)(?:\.\d+)?$/;

export function withSupabaseCookieCleanup(request, cookiesToSet) {
  const cookies = Array.isArray(cookiesToSet) ? cookiesToSet : [];
  const setNames = new Set(cookies.map((cookie) => cookie.name));
  const touchedBases = new Set();

  cookies.forEach((cookie) => {
    const match = cookie.name.match(authCookiePattern);
    if (match) touchedBases.add(match[1]);
  });

  if (touchedBases.size === 0) return cookies;

  const cleanupCookies = request.cookies
    .getAll()
    .filter((cookie) => {
      const match = cookie.name.match(authCookiePattern);
      return match && touchedBases.has(match[1]) && !setNames.has(cookie.name);
    })
    .map((cookie) => ({
      name: cookie.name,
      value: '',
      options: {
        path: '/',
        maxAge: 0,
      },
    }));

  return [...cleanupCookies, ...cookies];
}
