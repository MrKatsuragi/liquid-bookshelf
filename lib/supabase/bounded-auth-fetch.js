// Bound auth transport only. Library, avatar and cover requests keep their existing cache/transport behavior.
export function createBoundedAuthFetch(fetcher = (...args) => globalThis.fetch(...args), timeoutMs = 20000) {
 return async (input, options = {}) => {
  const url = typeof input === 'string' ? input : input.url || String(input);
  if (!/\/auth\/v1\//.test(url)) return fetcher(input, options);
  const controller = new AbortController();
  const parent = options.signal || input.signal;
  const abort = () => controller.abort(parent.reason);
  if (parent?.aborted) abort(); else parent?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(new DOMException('Authentication timed out', 'TimeoutError')), timeoutMs);
  try { return await fetcher(input, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); parent?.removeEventListener('abort', abort); }
 };
}
