import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const BOOK_COVER_BUCKET = 'book-covers';
export const MAX_IMPORTED_COVER_BYTES = 5 * 1024 * 1024;
export const MAX_COVER_REDIRECTS = 3;

export const TRUSTED_COVER_HOSTS = new Set([
  'covers.openlibrary.org',
  'books.google.com',
  'books.googleusercontent.com',
]);

// Open Library serves its covers through archive.org: covers.openlibrary.org answers with a
// redirect to archive.org, which redirects to one of its iaNNN.us.archive.org servers. Those
// hosts are only accepted as redirect targets, never as the cover URL itself.
const isArchiveRedirectHost = (hostname) => hostname === 'archive.org' || /^ia\d{1,6}\.us\.archive\.org$/.test(hostname);
const isTrustedHost = (hostname, redirect) => TRUSTED_COVER_HOSTS.has(hostname) || (redirect && isArchiveRedirectHost(hostname));

const contentTypeExtensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export class CoverImportError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CoverImportError';
    this.code = code;
  }
}

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

export function normalizeTrustedCoverUrl(value, { redirect = false } = {}) {
  let url;
  try {
    url = new URL(String(value || ''));
  } catch {
    throw new CoverImportError('invalid_url', 'The selected cover URL is invalid.');
  }

  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
    throw new CoverImportError('unsafe_url', 'The selected cover source is not allowed.');
  }

  const hostname = url.hostname.toLowerCase();
  if (!isTrustedHost(hostname, redirect) || isBlockedHostname(hostname)) {
    throw new CoverImportError('untrusted_host', 'The selected cover source is not allowed.');
  }

  url.hostname = hostname;
  return url;
}

export function isPrivateIpAddress(address) {
  const normalized = String(address || '').toLowerCase().split('%')[0];
  if (isIP(normalized) === 4) {
    const octets = normalized.split('.').map(Number);
    const [first, second] = octets;
    return first === 0
      || first === 10
      || first === 127
      || (first === 169 && second === 254)
      || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && second === 168)
      || (first === 100 && second >= 64 && second <= 127)
      || (first === 198 && (second === 18 || second === 19))
      || first >= 224;
  }

  if (isIP(normalized) === 6) {
    if (normalized === '::1' || normalized === '::' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80:')) {
      return true;
    }
    const mappedIpv4 = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
    return mappedIpv4 ? isPrivateIpAddress(mappedIpv4) : normalized.startsWith('2001:db8:');
  }

  return true;
}

export async function assertPublicTrustedHost(url, lookupImpl = lookup, { redirect = false } = {}) {
  const hostname = url.hostname.toLowerCase();
  if (!isTrustedHost(hostname, redirect) || isBlockedHostname(hostname)) {
    throw new CoverImportError('untrusted_host', 'The selected cover source is not allowed.');
  }

  let addresses;
  try {
    addresses = await lookupImpl(hostname, { all: true, verbatim: true });
  } catch {
    throw new CoverImportError('host_lookup_failed', 'The cover source could not be reached.');
  }

  if (!addresses.length || addresses.some(({ address }) => isPrivateIpAddress(address))) {
    throw new CoverImportError('private_address', 'The cover source is not reachable.');
  }
}

export async function fetchTrustedCover(startUrl, {
  fetchImpl = fetch,
  lookupImpl = lookup,
  maxBytes = MAX_IMPORTED_COVER_BYTES,
  maxRedirects = MAX_COVER_REDIRECTS,
  timeoutMs = 7000,
} = {}) {
  let url = normalizeTrustedCoverUrl(startUrl);

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    await assertPublicTrustedHost(url, lookupImpl, { redirect: redirectCount > 0 });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url, {
        redirect: 'manual',
        signal: controller.signal,
        headers: { Accept: 'image/jpeg,image/png,image/webp' },
      });
    } catch (error) {
      throw new CoverImportError(error?.name === 'AbortError' ? 'timeout' : 'fetch_failed', 'The cover source could not be downloaded.');
    } finally {
      clearTimeout(timeout);
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location || redirectCount === maxRedirects) {
        throw new CoverImportError('redirect_rejected', 'The cover source redirect is not allowed.');
      }
      url = normalizeTrustedCoverUrl(new URL(location, url).toString(), { redirect: true });
      continue;
    }

    if (!response.ok) {
      throw new CoverImportError('provider_error', 'The cover source is temporarily unavailable.');
    }

    const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() || '';
    const extension = contentTypeExtensions.get(contentType);
    if (!extension) {
      throw new CoverImportError('invalid_content_type', 'The selected cover is not a supported image.');
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      throw new CoverImportError('too_large', 'The selected cover is too large.');
    }

    const body = await readBoundedBody(response, maxBytes);
    return { body, contentType, extension, sourceUrl: url.toString() };
  }

  throw new CoverImportError('redirect_rejected', 'The cover source redirect is not allowed.');
}

export function buildCoverStoragePath({ userId, bookId, sourceUrl, extension }) {
  const digest = createHash('sha256').update(String(sourceUrl)).digest('hex').slice(0, 20);
  return `${userId}/books/${bookId}/cover-${digest}.${extension}`;
}

function isBlockedHostname(hostname) {
  return hostname === 'localhost'
    || hostname.endsWith('.localhost')
    || hostname.endsWith('.local')
    || hostname === '0.0.0.0';
}

async function readBoundedBody(response, maxBytes) {
  if (!response.body?.getReader) {
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > maxBytes) throw new CoverImportError('too_large', 'The selected cover is too large.');
    return body;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new CoverImportError('too_large', 'The selected cover is too large.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}
