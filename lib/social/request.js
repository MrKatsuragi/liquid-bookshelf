const actions = new Set(['request', 'accept', 'ignore', 'cancel', 'remove', 'privacy', 'send-share', 'ignore-share', 'accept-share']);

export function socialBackendEnabled(environment, hostname) {
  if (environment.LIQUID_BOOKSHELF_SOCIAL_ENABLED !== 'true') return false;
  // Hosted deployments (Preview and Production) opt in with the flag alone.
  if (environment.VERCEL_ENV === 'preview' || environment.VERCEL_ENV === 'production') return true;
  let databaseHost;
  try {
    databaseHost = new URL(environment.NEXT_PUBLIC_SUPABASE_URL).hostname;
  } catch {
    return false;
  }
  return ['localhost', '127.0.0.1', '[::1]'].includes(databaseHost) && !environment.VERCEL_ENV && environment.NODE_ENV === 'development' && ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export class SocialInputError extends Error {}

export async function readSocialAction(request) {
  if (Number(request.headers.get('content-length')) > 4096) throw new SocialInputError('Request too large');
  const reader = request.body?.getReader();
  if (!reader) throw new SocialInputError('Missing request');
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const {
        done,
        value
      } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        throw new SocialInputError('Request too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let input;
  try {
    input = JSON.parse(new TextDecoder().decode(Uint8Array.from(chunks.flatMap(chunk => [...chunk]))));
  } catch {
    throw new SocialInputError('Invalid request');
  }
  if (!actions.has(input?.action)) throw new SocialInputError('Invalid action');
  if (input.action === 'send-share') {
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    if (!uuid.test(input.idempotencyKey || '') || !uuid.test(input.recipientId || '') || !Array.isArray(input.bookIds) || !input.bookIds.length || input.bookIds.length > 20 || !input.bookIds.every(id => typeof id === 'string' && uuid.test(id)) || typeof input.message !== 'string' || input.message.length > 400) throw new SocialInputError('Invalid share');
    return {
      action: input.action,
      recipientId: input.recipientId,
      bookIds: [...new Set(input.bookIds)],
      message: input.message.trim(),
      idempotencyKey: input.idempotencyKey
    };
  }
  // Library sharing is chosen per friend: targetId is the friend's user id.
  if (input.action === 'privacy') {
    if (typeof input.visible !== 'boolean' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.targetId || '')) throw new SocialInputError('Invalid visibility');
    return {
      action: 'privacy',
      targetId: input.targetId,
      visible: input.visible
    };
  }
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.targetId || '')) throw new SocialInputError('Invalid target');
  if (input.action === 'accept-share') {
    if (input.positions !== undefined && input.positions !== null && (!Array.isArray(input.positions) || !input.positions.length || input.positions.length > 20 || !input.positions.every(position => Number.isInteger(position) && position >= 1 && position <= 20))) throw new SocialInputError('Invalid selection');
    return {
      action: input.action,
      targetId: input.targetId,
      positions: input.positions == null ? null : [...new Set(input.positions)]
    };
  }
  return {
    action: input.action,
    targetId: input.targetId
  };
}
