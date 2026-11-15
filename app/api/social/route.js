import { socialSession } from '@/lib/server/social-session';
import { socialAssetAdmin } from '@/lib/server/social-assets';
import { fetchTrustedCover } from '@/lib/server/cover-import';
import { optimizeImportedCover } from '@/lib/server/optimize-cover';
import { handleSocialRequest } from '@/lib/social/backend';

export const runtime = 'nodejs';
const options = {
  environment: process.env,
  session: socialSession,
  admin: socialAssetAdmin,
  externalCover: fetchTrustedCover,
  optimizeCover: optimizeImportedCover
};

export const GET = request => handleSocialRequest(request, options);

export const POST = request => handleSocialRequest(request, options);
