import 'server-only';
import { socialAssetAdmin } from '@/lib/server/social-assets';
import { createKeepaliveHandler } from '@/lib/server/supabase-keepalive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = createKeepaliveHandler(socialAssetAdmin);
