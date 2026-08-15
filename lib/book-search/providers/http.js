export async function fetchWithTimeout(url, {
  headers = {},
  timeoutMs = 3200,
  cacheSeconds = 3600,
} = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers,
      next: { revalidate: cacheSeconds },
    });
  } finally {
    clearTimeout(timeout);
  }
}

export function providerResult(provider, records, startedAt, {
  status = 200,
  totalAvailable = null,
  error = '',
} = {}) {
  return {
    provider,
    records: records.filter(Boolean),
    elapsedMs: Date.now() - startedAt,
    status,
    totalAvailable,
    error,
  };
}
