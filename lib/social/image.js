import { socialBackendEnabled } from './request.js';

import { privateJson } from '../server/private-json.js';

const json = (error, status) => privateJson({ error }, status);

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);

export function validSocialStoragePath(descriptor) {
  const path = descriptor.path;
  return uuid(descriptor.ownerId) && ['book-covers', 'avatars'].includes(descriptor.bucket) && typeof path === 'string' && path.startsWith(descriptor.ownerId + '/') && path.length <= 1024 && !/[\\%?#\u0000-\u001f]/.test(path) && path.split('/').every(part => part && part !== '.' && part !== '..');
}

export async function handleSocialImage(request, {
  environment,
  session,
  admin,
  externalCover,
  optimizeCover
}) {
  const url = new URL(request.url);
  if (!socialBackendEnabled(environment, url.hostname)) return json('Social backend is not enabled.', 503);
  try {
    const kind = url.searchParams.get('kind');
    const target = url.searchParams.get('target');
    const book = url.searchParams.get('book');
    const position = url.searchParams.get('position');
    if (!['avatar', 'library', 'share', 'accepted'].includes(kind) || !uuid(target) || (kind === 'library' && !uuid(book)) || (kind === 'share' && (!/^\d{1,2}$/.test(position || '') || Number(position) < 1 || Number(position) > 20))) return json('Invalid image.', 400);
    const {
      user
    } = await session();
    if (!user) return json('Sign in required.', 401);
    const client = await admin();
    if (!client) return json('Social backend is awaiting setup.', 503);
    const result = await client.rpc('social_asset', {
      reader_id: user.id,
      kind,
      target_id: target,
      book_id: kind === 'library' ? book : null,
      item_position: kind === 'share' ? Number(position) : null
    });
    if (result.error) throw result.error;
    const asset = result.data;
    if (!asset) return json('Image unavailable.', 404);
    let body;
    let type;
    if (asset.path) {
      if (!validSocialStoragePath(asset)) return json('Image unavailable.', 404);
      const download = await client.storage.from(asset.bucket).download(asset.path);
      if (download.error) throw download.error;
      body = download.data;
      type = body?.type;
    } else if (asset.externalUrl) {
      const cover = await externalCover(asset.externalUrl);
      body = new Blob([cover.body], {
        type: cover.contentType
      });
      type = cover.contentType;
    } else return json('Image unavailable.', 404);
    if (!(body instanceof Blob) || !['image/jpeg', 'image/png', 'image/webp'].includes(type) || !body.size || body.size > (asset.bucket === 'avatars' ? 1024 * 1024 : 5 * 1024 * 1024)) return json('Image unavailable.', 404);
    if (asset.bucket !== 'avatars') {
      if (!optimizeCover) return json('Image unavailable.', 503);
      const optimized = await optimizeCover({
        body: Buffer.from(await body.arrayBuffer()),
        contentType: type
      });
      body = new Blob([optimized.body], {
        type: optimized.contentType
      });
      type = optimized.contentType;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(type) || !body.size || body.size > 5 * 1024 * 1024) return json('Image unavailable.', 404);
    }
    return new Response(body, {
      headers: {
        'Content-Type': type,
        'Content-Length': String(body.size),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin'
      }
    });
  } catch (error) {
    if (error?.code === '42501') return json('Image unavailable.', 403);
    return json('Image unavailable.', 503);
  }
}
