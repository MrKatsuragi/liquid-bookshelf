import { socialSession } from '@/lib/server/social-session';
import { socialAssetAdmin } from '@/lib/server/social-assets';
import { fetchTrustedCover } from '@/lib/server/cover-import';
import { optimizeImportedCover } from '@/lib/server/optimize-cover';
import { handleSocialImage } from '@/lib/social/image';

export const runtime = 'nodejs';

export const GET = request => handleSocialImage(request, {
  environment: process.env,
  session: socialSession,
  admin: socialAssetAdmin,
  externalCover: fetchTrustedCover,
  optimizeCover: optimizeImportedCover
});
