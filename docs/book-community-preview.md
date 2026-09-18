# Discovery and book community Preview

This feature is Preview-only. No migration has been applied to hosted Supabase.
The existing feedback migration is still separate and pending.

## UI

- Today's Pick stays visible, selects unread books first, and reuses the current local library and resolved cover. The stage spans the full library content width; its centered front face is at most 652px with a 220px minimum content height. A tinted light/dark surface differentiates it from the page. The inward-angled, faded side slices are visual demos of the same book; they have no carousel behavior or separate signing requests.
- Existing books open in read-only detail mode with a large cover, title/author and an Edit button. Edit/Cancel stays on the same URL. Save keeps the targeted local-state mutation.
- Add/Edit contains only private metadata, with no Community panel or Find edition button. Metadata uses the full width in four desktop columns, two tablet columns and one phone column. The camera is integrated beside ISBN. Year, barcode, series and issue metadata are also editable.
- Searches begin after typing at least three characters, debounce 350ms, deduplicate concurrent requests and cache in memory for 20 minutes. Search v3 providers, normalization and ranking are shared. Both fields return complete book/edition rows. Title intent ranks exact, prefix, contained, normalized token and one-typo matches before provider quality ties. Author intent ranks matching author names first, then normalized titles A–Z within each author group. Either selection fills all available metadata using the same transformation, including editionAuthor and author-array fallback. Pointer selection retains input focus so mobile blur cannot remove a result before selection. Failed field-provider responses show a temporary-unavailable message and are not cached as empty results; ordinary Search v3 behavior remains unchanged. Intent caches stay separate because title results cannot safely represent the full list of an author’s books.

## Refinement behavior

- Community is mounted only in Book Detail view. Add/Edit selection does not fetch social data.
- Detail reserves Publisher, Language and Year rows, using `—` when missing. Owned has no badge or Ownership row; Borrowed/Lent appear beside reading status. Lent-to identity stays in metadata. Author is 1.2rem, semibold, below the title.
- Hover state originally lived in the entire Community panel, rerendering its comments on each half-star boundary. It now lives in an isolated memoized rating control; there is no per-pixel handler. Ten half-star tap zones remain. No measured FPS claim is made.
- Composer starts at one line, grows with content to 172px (roughly 7 lines), then scrolls internally. Manual resizing is disabled; successful Send clears content and returns it to one line.
- Discovery uses 900px perspective with opposite 28-degree Y rotations and 0.38 side opacity. Front-face overlap exposes nominal side strips of about 22.5% on desktop and 15% on phone; actual projected widths vary with perspective. All three faces reuse the same cover element/URL; no new signing path exists.
- Phone menus have a 32px visible box, centered 16px dots and a 44px effective touch area. Medium titles reserve the visible box space; list titles gain 8px by reducing reserved right padding. Cover-card titles remain below the menu.
- Existing signing cache/deduplication, lazy covers, same-account hydration guards and targeted library mutations are unchanged.

See [the current cache/discovery review](private-library-cache-preview.md) for the Daily Pick lock, persistent-cache architecture and current verification.

## Previous refinement verification

113 deterministic tests passed, including isolated PGlite feedback/community RLS checks. 245 browser checks passed: book experience 115, Daily Pick 27, feedback 45, toolbar/menu 52 and login 6. Lint/build passed; dependency audit found no known vulnerabilities. The live search script completed with exit code 0; upstream provider rate limits prevented confirming live `dosto` results in that run. Mocked edition results cover the matching/sorting/full-autofill behavior, including iPhone-sized selection. Hosted community persistence remains untested and disabled because no migration was applied.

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
