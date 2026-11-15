import { createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';
import { privateJson } from '@/lib/server/private-json';
import { socialSession } from '@/lib/server/social-session';
import { socialAssetAdmin } from '@/lib/server/social-assets';
import { optimizeImportedCover } from '@/lib/server/optimize-cover';
import { validSocialStoragePath } from '@/lib/social/image';
import { isProfileUuid } from '@/lib/profile/view';

export const runtime = 'nodejs';
// A profile page loads many covers at once; this only stops one address from draining storage traffic.
const perIp = createRateLimiter({ limit: 300, windowMs: 60 * 1000 });
const fail = (error, status) => privateJson({ error }, status);
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

// A profile picture or a cover kept in private storage. profile_asset checks the viewer;
// pictures of public profiles may be cached by the CDN (the URL carries a revision).
export async function GET(request) {
  const limited = overIpLimit(perIp, request);
  if (limited) return limited;
  const url = new URL(request.url);
  const owner = url.searchParams.get('owner'), kind = url.searchParams.get('kind'), book = url.searchParams.get('book');
  if (!isProfileUuid(owner) || !['avatar', 'banner', 'cover'].includes(kind) || (kind === 'cover' && !isProfileUuid(book))) return fail('Invalid image.', 400);
  try {
    const { user } = await socialSession();
    const client = await socialAssetAdmin();
    if (!client) return fail('Profiles are unavailable.', 503);
    const result = await client.rpc('profile_asset', { reader_id: user?.id || null, owner_id: owner, kind, book_id: kind === 'cover' ? book : null });
    if (result.error) return fail('Image unavailable.', result.error.code === '42501' ? 403 : 503);
    const asset = result.data;
    if (!asset?.path || !validSocialStoragePath(asset)) return fail('Image unavailable.', 404);
    const download = await client.storage.from(asset.bucket).download(asset.path);
    if (download.error) throw download.error;
    let body = download.data, type = body?.type;
    if (!(body instanceof Blob) || !imageTypes.includes(type) || !body.size || body.size > 5 * 1024 * 1024) return fail('Image unavailable.', 404);
    if (asset.bucket === 'book-covers') {
      const optimized = await optimizeImportedCover({ body: Buffer.from(await body.arrayBuffer()), contentType: type });
      body = new Blob([optimized.body], { type: optimized.contentType }); type = optimized.contentType;
      if (!imageTypes.includes(type) || !body.size) return fail('Image unavailable.', 404);
    }
    return new Response(body, { headers: {
      'Content-Type': type, 'Content-Length': String(body.size), 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': asset.public ? 'public, max-age=3600, s-maxage=86400' : 'private, max-age=3600',
    } });
  } catch {
    return fail('Image unavailable.', 503);
  }
}
