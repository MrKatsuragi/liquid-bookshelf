// Small pure helpers shared by the profile page, its routes and the app.
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const revision = /^[a-f0-9]{32}$/;

export function isProfileUuid(value) { return typeof value === 'string' && uuid.test(value); }

// Any existing username (older ones may hold spaces or symbols), but never a path separator
// or control character; links encode it.
export function isProfileHandle(value) { return typeof value === 'string' && value === value.trim() && /^[^/\\?#%\u0000-\u001f]{1,32}$/u.test(value); }

export function profilePath(username) { return isProfileHandle(username) ? `/u/${encodeURIComponent(username)}` : ''; }

// Pictures and private covers go through /api/profile/image; the revision busts caches.
export function profileImageUrl({ owner, kind, book, version }) {
  if (!isProfileUuid(owner) || !revision.test(version || '') || !['avatar', 'banner', 'cover'].includes(kind)) return '';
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

// Library pages hold 48 books; a full page means there may be more.
export const PROFILE_PAGE_SIZE = 48;
export function profileNextOffset(books = [], offset = 0) {
  return books.length === PROFILE_PAGE_SIZE ? offset + PROFILE_PAGE_SIZE : null;
}

// Library filters as the books route and RPC accept them.
export function profileLibraryQuery({ read = 'all', q = '', sort = 'recent', offset = 0 } = {}) {
  return {
    read_filter: ['all', 'read', 'unread'].includes(read) ? read : 'all',
    search: String(q || '').trim().slice(0, 80),
    sort_by: ['recent', 'title', 'author'].includes(sort) ? sort : 'recent',
    page_offset: Number.isInteger(offset) && offset >= 0 && offset <= 20000 ? offset : 0,
  };
}
