export function sameCommunityOrigin(request) {
  const url = new URL(request.url);
  return request.headers.get('origin') === `${url.protocol}//${request.headers.get('host') || url.host}`;
}
export class CommunityInputError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export async function readCommunityBody(request, max = 16000) {
  if (Number(request.headers.get('content-length') || 0) > max) throw new CommunityInputError('Request is too large.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new CommunityInputError('Invalid request.');
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); throw new CommunityInputError('Request is too large.', 413); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new CommunityInputError('Invalid request.'); }
}
