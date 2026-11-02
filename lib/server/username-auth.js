import { createClient } from '@supabase/supabase-js';

export const genericAuthError = 'Invalid username/email or password.';

export function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

export function isValidUsername(value) {
  const normalized = normalizeUsername(value);
  return normalized.length >= 3 && normalized.length <= 32 && /^[\p{L}\p{N}_.-]+$/u.test(normalized);
}

export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export async function resolveUsernameUserId(username) {
  const client = createServiceClient();
  if (!client) return { userId: null, unavailable: true };

  const { data, error } = await client.rpc('resolve_username_user_id', {
    input_username: normalizeUsername(username),
  });
  return { userId: data || null, unavailable: false, error };
}

export function createAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;
  return createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export function createServiceAdminClient() {
  return createServiceClient();
}
