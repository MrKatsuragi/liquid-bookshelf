// A small fixed-window counter kept in this server instance's memory. The Vercel Firewall
// rules are the main limit (shared by every instance, applied before a function runs);
// this is the backstop inside the code, mainly against password guessing. Memory stays
// bounded: at most `maxKeys` keys, oldest dropped first.
export function createRateLimiter({ limit, windowMs, maxKeys = 5000, now = Date.now }) {
  const windows = new Map();
  function current(key) {
    const time = now();
    const entry = windows.get(key);
    if (entry && time - entry.start < windowMs) return entry;
    windows.delete(key);
    return null;
  }
  return {
    // True when `key` has used up its window; does not count anything.
    blocked(key) {
      return (current(key)?.count || 0) >= limit;
    },
    // Counts one hit and returns true when it went over the limit.
    hit(key) {
      const entry = current(key) || { start: now(), count: 0 };
      entry.count += 1;
      windows.delete(key);
      windows.set(key, entry);
      while (windows.size > maxKeys) windows.delete(windows.keys().next().value);
      return entry.count > limit;
    },
    reset(key) {
      windows.delete(key);
    },
    // Seconds until `key`'s window ends, for Retry-After.
    retryAfter(key) {
      const entry = current(key);
      return entry ? Math.max(1, Math.ceil((entry.start + windowMs - now()) / 1000)) : 0;
    },
  };
}

// The caller's IP as Vercel reports it. Vercel sets x-forwarded-for itself, so the first
// entry is the real client, not a value the client chose.
export function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
}

// Keeps a Map from growing without end: drops the oldest entries past `maxEntries`.
export function capMap(map, maxEntries) {
  while (map.size > maxEntries) map.delete(map.keys().next().value);
}

// A JSON 429 when this request's IP is over `limiter`'s limit, otherwise null (and counted).
export function overIpLimit(limiter, request) {
  const ip = clientIp(request);
  if (!limiter.hit(ip)) return null;
  return Response.json(
    { error: 'Too many requests. Please wait a moment.' },
    { status: 429, headers: { 'Retry-After': String(limiter.retryAfter(ip)), 'Cache-Control': 'no-store' } },
  );
}
