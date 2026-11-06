import 'server-only';
import { createServiceAdminClient } from './username-auth';
import { feedbackSession } from './feedback-session';
import { BOOK_COVER_BUCKET } from './cover-import';
import { sameCommunityOrigin } from '../community/request.js';
import { isSmallCopy, shrinkCover, smallPathFor } from '../covers/small-copy.js';

// Owner-only Storage maintenance (Control Room → Storage). Early uploaded covers were saved as
// large PNGs; this converts them to the same WebP that new uploads get, in three steps the
// owner triggers:
//   check   – counts and a few sample conversions; writes nothing.
//   convert – a small batch: upload "<old>-small.webp", point every book at it. The original
//             stays, so this can be undone by pointing books back.
//   remove  – deletes the old PNGs no book references any
//             more (checked again right before deleting). A failed conversion keeps its book
//             on the original, so that original is never removed.
export const CONVERT_BATCH = 8;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

function must(result) {
  if (result.error) throw result.error;
  return result.data;
}

// Every stored cover with its size and type, folder by folder (folders are user ids).
async function storedCovers(admin) {
  const owners = new Set();
  for (let offset = 0; ; offset += 1000) {
    const rows = must(await admin.from('books').select('user_id').not('cover_path', 'is', null).order('id').range(offset, offset + 999));
    rows.forEach((row) => owners.add(row.user_id));
    if (rows.length < 1000) break;
  }
  const files = [];
  for (const owner of owners) {
    for (let offset = 0; ; offset += 1000) {
      const page = must(await admin.storage.from(BOOK_COVER_BUCKET).list(owner, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }));
      files.push(...page.filter((item) => item.id).map((item) => ({ path: `${owner}/${item.name}`, size: Number(item.metadata?.size) || 0, type: item.metadata?.mimetype || '' })));
      if (page.length < 1000) break;
    }
  }
  return files;
}

async function referencedPaths(admin, paths) {
  const used = new Set();
  for (let index = 0; index < paths.length; index += 100) {
    const rows = must(await admin.from('books').select('cover_path').in('cover_path', paths.slice(index, index + 100)));
    rows.forEach((row) => used.add(row.cover_path));
  }
  return used;
}

async function survey(admin) {
  const files = await storedCovers(admin);
  const large = files.filter((file) => file.type === 'image/png' && !isSmallCopy(file.path));
  const used = await referencedPaths(admin, large.map((file) => file.path));
  const pending = large.filter((file) => used.has(file.path));
  // Converted originals and the few PNGs no book ever used.
  const removable = large.filter((file) => !used.has(file.path));
  const sum = (list) => list.reduce((total, file) => total + file.size, 0);
  return {
    pending, removable,
    summary: {
      totalFiles: files.length,
      totalBytes: sum(files),
      toConvert: pending.length,
      toConvertBytes: sum(pending),
      originalsToRemove: removable.length,
      originalsToRemoveBytes: sum(removable),
    },
  };
}

async function download(admin, path) {
  const blob = must(await admin.storage.from(BOOK_COVER_BUCKET).download(path));
  return Buffer.from(await blob.arrayBuffer());
}

async function convertOne(admin, file) {
  const original = await download(admin, file.path);
  const small = await shrinkCover(original);
  // Already as small as it gets: the same bytes move to the new name, so the book still moves
  // off the original and nothing is left waiting.
  const kept = small.length >= original.length;
  const target = smallPathFor(file.path);
  must(await admin.storage.from(BOOK_COVER_BUCKET).upload(target, kept ? original : small, { contentType: kept ? file.type : 'image/webp', cacheControl: '31536000', upsert: true }));
  must(await admin.from('books').update({ cover_path: target }).eq('cover_path', file.path));
  return kept ? { path: file.path, kept: true } : { path: file.path, before: original.length, after: small.length };
}

export async function handleCoverMaintenance(request) {
  if (request.method !== 'GET' && !sameCommunityOrigin(request)) return json({ error: 'Request denied.' }, 403);
  const { user, isAdmin } = await feedbackSession();
  if (!user || !isAdmin) return json({ error: 'Not found.' }, 404);
  const admin = createServiceAdminClient();
  if (!admin) return json({ error: 'Unavailable.' }, 503);
  try {
    if (request.method === 'GET') return json((await survey(admin)).summary);
    const body = await request.json().catch(() => null);
    const action = body?.action;
    const { pending, removable } = await survey(admin);
    if (action === 'sample') {
      const samples = [];
      for (const file of pending.slice(0, 3)) {
        const original = await download(admin, file.path);
        samples.push({ before: original.length, after: (await shrinkCover(original)).length });
      }
      return json({ samples, ...(await survey(admin)).summary });
    }
    if (action === 'convert') {
      const results = [];
      for (const file of pending.slice(0, CONVERT_BATCH)) {
        try { results.push(await convertOne(admin, file)); } catch (error) {
          console.error('[Covers] Conversion failed', { code: String(error?.code || error?.name || 'unknown').slice(0, 20) });
          results.push({ path: file.path, failed: true });
        }
      }
      return json({ converted: results.filter((item) => item.after).length, kept: results.filter((item) => item.kept).length, failed: results.filter((item) => item.failed).length, saved: results.reduce((total, item) => total + (item.after ? item.before - item.after : 0), 0), ...(await survey(admin)).summary });
    }
    if (action === 'remove') {
      // Re-check right before deleting: nothing may point at these paths.
      const still = await referencedPaths(admin, removable.map((file) => file.path));
      const paths = removable.map((file) => file.path).filter((path) => !still.has(path));
      for (let index = 0; index < paths.length; index += 100) must(await admin.storage.from(BOOK_COVER_BUCKET).remove(paths.slice(index, index + 100)));
      return json({ removed: paths.length, ...(await survey(admin)).summary });
    }
    return json({ error: 'Unknown action.' }, 400);
  } catch (error) {
    console.error('[Covers] Request failed', { code: String(error?.code || error?.name || 'unknown').slice(0, 20) });
    return json({ error: 'That didn’t work. Try again.' }, 503);
  }
}
