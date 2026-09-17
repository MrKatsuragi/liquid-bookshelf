import { createClient } from '@supabase/supabase-js';

export const genericAuthError = 'Invalid username/email or password.';

export function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

export function isValidUsername(value) {
  const normalized = normalizeUsername(value);
  return normalized.length >= 3 && normalized.length <= 32 && /^[\p{L}\p{N}_.-]+$/u.test(normalized);
}

export function resolveSupabaseServerSecret(environment = process.env) {
  return environment.SUPABASE_SECRET_KEY || environment.SUPABASE_SERVICE_ROLE_KEY || '';
}

function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serverSecretKey = resolveSupabaseServerSecret();
  if (!url || !serverSecretKey) return null;
  return createClient(url, serverSecretKey, {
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

export async function authenticateUsername(username, password, dependencies = {}) {
  if (!isValidUsername(username) || !password) return null;
  const resolveUserId = dependencies.resolveUserId || resolveUsernameUserId;
  const createAdmin = dependencies.createAdmin || createServiceAdminClient;
  const createAuth = dependencies.createAuth || createAuthClient;
  const resolved = await resolveUserId(username);
  if (resolved.unavailable || resolved.error || !resolved.userId) return null;

  const admin = createAdmin();
  const auth = createAuth();
  if (!admin || !auth) return null;
  const { data: userData, error: userError } = await admin.auth.admin.getUserById(resolved.userId);
  const email = userData?.user?.email;
  if (userError || !email) return null;
  const { data, error } = await auth.auth.signInWithPassword({ email, password });
  return error || !data?.session ? null : data.session;
}
