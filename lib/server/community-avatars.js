import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { resolveSupabaseServerSecret } from './username-auth.js';
import { createSignedUrlCache } from '../ui/signed-url-cache.js';
const urls = createSignedUrlCache();
// Called only with IDs from already-authorized comment rows, never arbitrary API input.
export async function communityAvatars(userIds) {
  const secret = resolveSupabaseServerSecret();
  if (!secret || !userIds.length) return new Map();
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.from('profiles').select('user_id,avatar_path').in('user_id', [...new Set(userIds)].slice(0, 50));
  if (error) return new Map();
  const entries = await Promise.all((data || []).map(async profile => {
    const path = profile.avatar_path;
    if (!path || !path.startsWith(`${profile.user_id}/`)) return [profile.user_id, ''];
    try {
      const url = await urls.resolve(profile.user_id, 'avatars', path, async () => {
        const signed = await client.storage.from('avatars').createSignedUrl(path, 3600);
        return signed.error ? '' : signed.data.signedUrl;
      });
      return [profile.user_id, url];
    } catch { return [profile.user_id, '']; }
  }));
  return new Map(entries);
}
