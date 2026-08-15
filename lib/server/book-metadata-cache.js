import { createClient } from '@supabase/supabase-js';

let client;
let cacheUnavailable = false;

export async function readBookMetadataCache(cacheKey) {
  const supabase = serviceClient();
  if (!supabase || cacheUnavailable) return null;

  const { data, error } = await supabase
    .from('book_metadata_cache')
    .select('normalized_data, source_data, sources, expires_at')
    .eq('cache_key', cacheKey)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (error) {
    disableForMissingCacheTable(error);
    return null;
  }
  if (!Array.isArray(data?.normalized_data)) return null;
  return data;
}

export async function writeBookMetadataCache({
  cacheKey,
  lookupType,
  queryNormalized,
  isbn10,
  isbn13,
  candidates,
  providers,
  ttlHours,
}) {
  const supabase = serviceClient();
  if (!supabase || cacheUnavailable || !Array.isArray(candidates)) return false;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();
  const sources = [...new Set(candidates.flatMap((candidate) => candidate.sources || [candidate.source]).filter(Boolean))];
  const { error } = await supabase.from('book_metadata_cache').upsert({
    cache_key: cacheKey,
    lookup_type: lookupType,
    query_normalized: queryNormalized || null,
    isbn10: isbn10 || null,
    isbn13: isbn13 || null,
    normalized_data: candidates,
    source_data: { providers },
    sources,
    expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'cache_key' });
  if (error) {
    disableForMissingCacheTable(error);
    return false;
  }
  return true;
}

function serviceClient() {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  client = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  return client;
}

function disableForMissingCacheTable(error) {
  if (['42P01', '42501', 'PGRST205'].includes(error?.code)) cacheUnavailable = true;
}
