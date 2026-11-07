// Small pure helpers shared by the profile page, its routes and the app.
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const revision = /^[a-f0-9]{32}$/;

export function isProfileUuid(value) { return typeof value === 'string' && uuid.test(value); }

// Same rules as usernames (letters, numbers, _ . -), so a handle never needs escaping.
export function isProfileHandle(value) { return typeof value === 'string' && /^[\p{L}\p{N}_.-]{1,32}$/u.test(value); }

export function profilePath(username) { return isProfileHandle(username) ? `/u/${encodeURIComponent(username)}` : ''; }

// Pictures and private covers go through /api/profile/image; the revision busts caches.
export function profileImageUrl({ owner, kind, book, version }) {
  if (!isProfileUuid(owner) || !revision.test(version || '') || !['avatar', 'cover'].includes(kind)) return '';
  if (kind === 'cover' && !isProfileUuid(book)) return '';
  const query = new URLSearchParams({ owner, kind, v: version });
  if (kind === 'cover') query.set('book', book);
  return `/api/profile/image?${query}`;
}

export function profileCoverSrc(book, owner) {
  if (book?.cover_url && /^https:\/\//.test(book.cover_url)) return book.cover_url;
  return book?.cover_revision ? profileImageUrl({ owner, kind: 'cover', book: book.id, version: book.cover_revision }) : '';
}

export function profileLanguage(acceptLanguage = '') {
  for (const part of String(acceptLanguage).toLowerCase().split(',')) {
    const code = part.trim().slice(0, 2);
    if (['en', 'tr', 'de'].includes(code)) return code;
  }
  return 'en';
}

export function profileCursor(books = []) {
  const last = books.at(-1);
  return books.length === 48 && last ? { before: last.created_at, beforeId: last.id } : null;
}
