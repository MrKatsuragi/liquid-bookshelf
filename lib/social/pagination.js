import { SocialInputError } from './request.js';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function socialPageCursor(url) {
  if (!url.searchParams.has('before') && !url.searchParams.has('beforeId')) return null;
  const before = url.searchParams.get('before');
  const beforeId = url.searchParams.get('beforeId');
  const timestamp = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/;
  if (Number(before?.slice(0, 4)) < 1 || !timestamp.test(before || '') || !uuid.test(beforeId || '') || !Number.isFinite(Date.parse(before))) throw new SocialInputError('Invalid page');
  const day = before.slice(0, 10);
  const calendar = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== day) throw new SocialInputError('Invalid page');
  // Retain PostgreSQL microseconds. Date.toISOString would truncate precision
  // and skip books/shares that differ only within the same millisecond.
  return {
    before,
    beforeId
  };
}

export function applySocialCursor(query, cursor) {
  return cursor ? query.or(`created_at.lt.${cursor.before},and(created_at.eq.${cursor.before},id.lt.${cursor.beforeId})`) : query;
}

export function nextSocialPage(rows, size, total = null) {
  const last = rows.at(-1);
  return rows.length === size && (total == null || total > size) ? {
    before: last.created_at,
    beforeId: last.id
  } : null;
}
