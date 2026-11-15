import { createRateLimiter, overIpLimit } from '@/lib/server/rate-limit';
import { socialSession } from '@/lib/server/social-session';
import { socialAssetAdmin } from '@/lib/server/social-assets';
import { fetchTrustedCover } from '@/lib/server/cover-import';
import { optimizeImportedCover } from '@/lib/server/optimize-cover';
import { handleSocialImage } from '@/lib/social/image';

export const runtime = 'nodejs';

// Friends' covers and pictures; this only stops one address from draining storage traffic.
const perIp = createRateLimiter({ limit: 300, windowMs: 60 * 1000 });

export const GET = request => overIpLimit(perIp, request) || handleSocialImage(request, {
  environment: process.env,
  session: socialSession,
  admin: socialAssetAdmin,
  externalCover: fetchTrustedCover,
  optimizeCover: optimizeImportedCover
});
