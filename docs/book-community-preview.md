# Discovery and book community Preview

This feature is Preview-only. No migration has been applied to hosted Supabase.
The existing feedback migration is still separate and pending.

## UI

- Today's Pick stays visible, selects unread books first, and reuses the current local library and resolved cover. Its active card has more vertical padding. The tilted, faded side cards are visual demos of the same book; they have no carousel behavior or separate signing requests.
- Existing books open in read-only detail mode with a large cover, title/author and an Edit button. Edit/Cancel stays on the same URL. Save keeps the targeted local-state mutation.
- Add/Edit uses two equal desktop columns (metadata/community), stacked below 700px. Title/Author search is embedded in the respective field. ISBN lookup and scanning remain beside ISBN. Year, barcode, series and issue metadata are also editable.
- Searches begin after typing at least three characters, debounce 350ms, deduplicate concurrent requests and cache in memory for 20 minutes. Search v3 providers, normalization and ranking are shared. Field-specific provider query adapters and result filtering prevent mixing author/title suggestions. Selecting an author changes only Author.

## Community identity

Canonical identity prefers validated ISBN-13, including ISBN-10 conversion, then stable provider edition IDs. Private library row IDs are never canonical identities.
The metadata fallback requires title, author, publisher, language and year; it includes media type, series and issue. It is approximate: missing/inconsistent metadata can split the same edition, while identical edition metadata can still collide. It deliberately avoids attaching incomplete manual entries to unrelated conversations. Provider-only references may split the same edition across providers until a trusted reconciliation mechanism exists.

The selected canonical entity is pinned during private editing. Saving private metadata never updates an existing public entity. Reopening resolves identity from persisted private metadata; changing ISBN intentionally changes which edition is displayed on the next open. Provider-only IDs are not newly persisted into the private books schema, so those selections may become unavailable after reopening unless enough edition metadata remains.

## Migration and security

Migration: `supabase/migrations/20260917213952_public_book_community.sql`.

- `public_book_entities`: unique canonical key, limited edition metadata. Authenticated read/insert; no client updates/deletes of shared metadata.
- `public_book_ratings`: half-star numeric values from 0.5–5, unique `(public_book_id,user_id)`. Authenticated read; only own insert/update. Identity and timestamps are protected by grants/trigger.
- `public_book_comments`: authenticated public read, own insert/body update/delete, 1000-character limit. Keyset pagination loads 30 newest comments and displays them oldest first; Load older preserves reading position.
- Private trigger enforces authenticated ownership and atomic per-user cooldowns: ratings one second, comments five seconds. It cannot be invoked through the Data API.
- Narrow authenticated profile RPC returns username/default avatar ID for commenters; it never exposes email or private profile data. Custom avatar signing uses a server-only Supabase secret, only for IDs from authorized comment rows, and the existing memory cache/deduplication utility. Without that server key, default avatar behavior remains available.
- `/api/community` independently verifies the authenticated session. Writes verify same origin, derive user ID from the session, validate canonical reference/rating/body and rely on RLS using the authenticated Supabase client. Public records are only inserted when a reader explicitly posts; viewing never creates records.
- Aggregate ratings are calculated in PostgreSQL. Social data loads only when a selected book/detail is mounted, never for library cards or Today's Pick.

## Demo and later activation

Until separately approved, keep `LIQUID_BOOKSHELF_COMMUNITY_ENABLED` unset.
Preview deployments display explicitly synthetic comments and a labelled demo average. Stars can preview half-star choices locally; the message states that nothing was saved. Sending comments is disabled and the server rejects writes. Production deployments and Production hostnames never return demo social content.

After a separate database approval, apply this migration to an isolated Preview Supabase project, configure its Preview environment variables, and set the server-only `LIQUID_BOOKSHELF_COMMUNITY_ENABLED=true`. Do not apply it to Production or repoint Preview writes to Production. The flag also refuses activation for Vercel Production deployments.

Initial UI supports posting/changing ratings and posting comments. Own comment edit/delete is secured in the schema but has no UI yet. Reporting/moderation controls remain future work. No realtime subscriptions or focus refetching were added.

## Review

Review discovery on desktop/phone/iPad, open a book, enter Edit, type a title/author and choose a result, Cancel, then save a private metadata change. Inspect half-star choices, synthetic avatar/message layout, composer and conversation scrolling. Community writes remain unavailable until database approval.
