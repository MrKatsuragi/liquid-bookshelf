// Memory-only, one-hour private URLs. Never persist bearer URLs to storage.
export function createSignedUrlCache({ now = Date.now, ttlMs = 3600000, skewMs = 60000, maxEntries = 1024 } = {}) {
  const entries = new Map();
  let generation = 0;
  return {
    async resolve(userId, bucket, path, generate) {
      if (!userId || !path) return '';
      const key = JSON.stringify([userId, bucket, path]);
      const existing = entries.get(key);
      if (existing?.pending) return existing.pending;
      if (existing?.url && existing.expiresAt - skewMs > now()) return existing.url;
      const startedAt = now();
      const version = generation;
      const entry = {};
      const pending = Promise.resolve().then(generate).then((url) => {
        if (version === generation && entries.get(key) === entry) {
          if (url) entries.set(key, { url, expiresAt: startedAt + ttlMs });
          else entries.delete(key);
        }
        return url;
      }, (error) => {
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      });
      entry.pending = pending;
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
      entries.set(key, entry);
      return pending;
    },
    clear() { generation += 1; entries.clear(); },
  };
}
