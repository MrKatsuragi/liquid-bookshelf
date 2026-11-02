import 'server-only';
import { createAuthClient } from '@/lib/server/username-auth';
import { createKeepaliveHandler } from '@/lib/server/supabase-keepalive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = createKeepaliveHandler(createAuthClient);
