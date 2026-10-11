# Supabase keepalive

GET /api/cron/supabase-keepalive requires Authorization: Bearer CRON_SECRET. Missing server secret or incorrect authorization returns 401 before creating a client. SHA-256 digests are compared with timingSafeEqual. Responses are no-store and never include database rows or secrets.

Reuses socialAssetAdmin, the existing server-only admin client (SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY; NEXT_PUBLIC_SUPABASE_URL). Session persistence, auto refresh and URL session detection are disabled. One read-only books select(id).limit(1) request; no retry loop, Storage, Auth, covers, avatars or client heartbeat. Empty tables succeed. Failure returns 503 and {ok:false} without private details.

vercel.json schedules 0 12 * * * (daily UTC). Preview does not activate the scheduler. Future Production release requires a long random server-only CRON_SECRET in Production, existing server database credentials, intentional release of this code/configuration, and verification of the first cron invocation. No Production environment changes are part of this task.

365 nominal scheduled runs/year, each at most one small row/field. Success body is 11 UTF-8 bytes, about 4,015 bytes/year of API response bodies, excluding HTTP/TLS/platform overhead. A UUID row JSON is approximately 47 bytes, about 17 KB/year of database response bodies; headers/transport are additional, so this is not a billing estimate or total-traffic cap. Keepalive cannot resume an already paused project and is not a guarantee of Supabase pause policy.
