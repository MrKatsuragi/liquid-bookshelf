// API routes only signed-in readers may call (checked in the session proxy). Book search,
// covers and ratings call paid or rate-limited providers (Google Books) and fill the shared
// search cache; the app only calls them from inside a library.
const signedInApiPaths = ['/api/book-search', '/api/book-cover', '/api/book-rating'];

export function requiresSignIn(pathname) {
  return signedInApiPaths.some((path) => pathname === path || pathname.startsWith(path + '/'));
}
