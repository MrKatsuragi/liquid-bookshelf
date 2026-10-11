import { createHash, timingSafeEqual } from 'node:crypto';

export function createKeepaliveHandler(getClient, getSecret = () => process.env.CRON_SECRET) {
  return async function GET(request) {
    const secret = getSecret();
    const header = request.headers.get('authorization') || '';
    const digest = value => createHash('sha256').update(value).digest();
    const reply = (ok, status) => Response.json({ ok }, { status, headers: { 'Cache-Control': 'no-store' } });
    if (!secret || !timingSafeEqual(digest(header), digest('Bearer ' + secret))) return reply(false, 401);
    try {
      const client = getClient();
      if (!client) return reply(false, 503);
      const { error } = await client.from('books').select('id').limit(1);
      return reply(!error, error ? 503 : 200);
    } catch { return reply(false, 503); }
  };
}
