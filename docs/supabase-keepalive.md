# Supabase keepalive

Supabase pauses free projects after a week without activity. A daily Vercel cron
makes one tiny database read so the project stays awake. Active in Production
since v2.3.3.

## How it works

- `vercel.json` schedules `GET /api/cron/supabase-keepalive` at `0 12 * * *`
  (daily, 12:00 UTC). Vercel only runs crons for Production deployments.
- The route requires `Authorization: Bearer <CRON_SECRET>`; Vercel sends this
  header automatically. A missing secret or wrong header returns 401 before any
  database client is created. SHA-256 digests are compared with `timingSafeEqual`.
- It uses the public client (`createAuthClient`: `NEXT_PUBLIC_SUPABASE_URL` and the
  publishable key), so no server secret is needed. One `books select(id) limit(1)`
  request: row-level security returns no rows to an anonymous caller, but it is
  still a real database query, which is what counts as activity.
- No retries, Storage, Auth, covers, avatars or client-side heartbeat. Responses
  are `no-store` and are only `{"ok":true}` (200) or `{"ok":false}` (401/503).
- `proxy.js` excludes this path from the session middleware.

## Configuration

- `CRON_SECRET`: a long random value, set as a Vercel Secret in Production (and
  separately in Preview for testing). Its value is never needed by people.

## Checking it

- Vercel → Project → Logs, filter by `/api/cron/supabase-keepalive`: one 200 per
  day. A 401 means `CRON_SECRET` is missing in that environment; a 503 means the
  database could not be reached (for example, the project was already paused —
  the keepalive cannot resume a paused project; restore it in the Supabase
  dashboard).

About 365 runs a year with an 11-byte response each. This keeps the project
active under Supabase's current inactivity policy; it is not a guarantee if that
policy changes.
