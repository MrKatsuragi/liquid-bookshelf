// A JSON reply about a signed-in reader: browsers and CDNs must never cache or share it.
export function privateJson(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
