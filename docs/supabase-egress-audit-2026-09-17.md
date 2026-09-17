# Feedback polish and Supabase egress audit — 17 September 2026

## Scope and evidence

Work continues on `codex/feedback-owner-admin-preview` from `70ac9c208af192ea12a00878beedfd3fd4ff0df0`. This is Preview only. Evidence comes from the authenticated organization Usage dashboard, bounded read-only Explorer Logs queries, read-only Postgres diagnostics, and the checked-out application. No billing, permissions, hosted schema or Storage data were changed. No identities, private filenames, IP addresses or signed tokens are included here.

## Verified plan and billing usage

| Metric | Previous billing cycle (6 Aug–6 Sep) | Current billing cycle (6 Sep–6 Oct), as observed |
| --- | ---: | ---: |
| Uncached/origin egress | 9.327 GB | 0.32 GB |
| Cached egress | 0.114 GB | 0 GB, dashboard rounding |
| Monthly active users | 15 | 3 |
| Edge Function invocations | 5 | 0 |
| Realtime messages / peak connections | No data / zero usage | Zero |

Plan: Free, verified through both dashboard and connector. Quotas are separate: **5 GB uncached and 5 GB cached**. The previous uncached quota was exceeded by **4.327 GB (86.54%)**; cached usage was under quota. These are billing cycles, not calendar-month totals. The dashboard previous-cycle chart covers August even though one period heading retains the current-cycle label.

The dashboard still displays a previous-cycle quota warning and a grace-period restriction date of **17 September 2026**. Recent successful requests do not prove that the warning has been cleared. No plan upgrade or payment was attempted. [Official egress definitions and separate quotas](https://supabase.com/docs/guides/platform/manage-your-usage/egress).

## What caused the excess: verified service, incomplete historical attribution

The largest daily bar, **16 August 2026**, reports:

| Service | Day's transferred data | Day's share |
| --- | ---: | ---: |
| Storage | **6.297 GB** | **99.8%** |
| PostgREST / database API | 11.758 MB | 0.2% |
| Auth | 278.61 KB | Rounded 0.0% |

That single day accounts for approximately **66.7% of the entire previous cycle's 9.441 GB combined egress**, and its Storage bytes alone exceed 5 GB. The daily service breakdown includes cached egress; it must not be labeled 6.297 GB uncached. Storage is conclusively the main source of the spike. Exact full-cycle covers-versus-avatars, database, Auth, Functions, pooler and other byte totals are **unknown**, not estimated from SQL counts. Realtime recorded no usage; no exact byte claim is inferred from that alone.

The current daily chart is much lower than the August spike. This does not prove a one-time incident, a resolved bug or legitimate traffic growth. Free API/database logs retain one day, so the August request-level history is unavailable here. Consequently the audit cannot establish which clients or individual objects caused the historical bytes, nor prove or exclude abuse. [Official retention limits](https://supabase.com/pricing).

## Storage inventory (read-only)

| Bucket | Private? | Objects | Stored bytes |
| --- | --- | ---: | ---: |
| book-covers | Yes | 235 | 193,346,724 (~193.35 MB) |
| avatars | Yes | 4 | 835,908 (~0.84 MB) |
| feedback | Absent | 0 | 0 |

Largest cover is 2,475,616 bytes; largest avatar 471,149 bytes. The books table has 685 rows across users, with 233 stored cover references / distinct paths. Stored bytes are inventory, **not delivered bytes**; object count and bucket size do not determine historical traffic. No feedback tables or bucket exist in the hosted database. Feedback screenshots cannot explain August traffic. External provider images delivered directly by Open Library/Google Books do not consume Supabase Storage egress.

## Top ten API request groups — latest bounded one-hour Logs query

The following query groups `edge_logs` by `request.method` and `request.path`, masking private path suffixes before returning results. Counts are requests, not byte totals. POST signs an object; GET delivers it; OPTIONS is a preflight. These are a recent window and include interactive testing/administrative activity; they are not a monthly projection.

| Rank | Method / endpoint | Requests |
| --- | --- | ---: |
| 1 | POST /storage/v1/object/sign/book-covers/[user]/[object] | **1,848** |
| 2 | OPTIONS same cover endpoint | **1,155** |
| 3 | GET same cover endpoint | **174** |
| 4 | GET /auth/v1/user | 79 |
| 5 | GET /rest/v1/books | 37 |
| 6 | GET /rest/v1/profiles | 33 |
| 7 | GET /rest/v1/categories | 33 |
| 8 | GET /rest/v1/tags | 33 |
| 9 | POST /storage/v1/object/sign/avatars/[user]/[object] | **32** |
| 10 | GET same avatar endpoint | **26** |

Cover signing requests are about **10.6 times downloads** in this window. Every retained private-object download was an edge cache **MISS**: 174/174 cover GETs and 26/26 avatar GETs; there were no observed HITs. The ten busiest masked cover objects each recorded 21 events: 8 signing POSTs, 8 downloads and 5 preflights. This proves repeated signing plus repeated origin delivery in the recent window; it does not establish August's object-level distribution. Recent service event counts were 3,577 API Gateway, 2,061 Storage, 1,556 PgBouncer, 116 Auth, 13 Auth audit, 17 Postgres, 10 Realtime and 7 PostgREST. Different service layers can record the same request, so those figures must not be summed as unique HTTP requests.

## Top ten cumulative application/database query shapes

`extensions.pg_stat_statements` statistics reset: **7 August 2026 09:28:59.809658 UTC**. These are cumulative query-shape calls since reset, **not monthly HTTP requests**, delivered rows or bytes. SQL aggregation may return one result row containing many API rows. Private query literals are omitted.

| Rank | Normalized query shape | Calls |
| --- | --- | ---: |
| 1 | Storage object ID lookup | 42,590 |
| 2 | Storage metadata/version lookup | 16,219 |
| 3 | Storage object lookup excluding archived | 2,589 |
| 4 | REST book-tag delete | 1,024 |
| 5 | REST library books with tags/categories, shape A | 982 |
| 6 | REST library books with tags/categories, shape B | 830 |
| 7 | REST book-tag insert | 514 |
| 8 | REST book update | 498 |
| 9 | Other books/profiles query, shape A | 455 |
| 10 | Other books/profiles query, shape B | 387 |

## Code findings and safe optimizations

- Before: unique cover paths were deduplicated inside a single hydration, but each subsequent hydration generated fresh one-hour URLs. Avatar hydration also regenerated its one-hour URL. Signing does **not** occur on every React render. View switches use already-resolved URLs.
- Before: same-account `TOKEN_REFRESHED` advanced the authentication version/generation and triggered full library/profile hydration. This also invalidated pending hydration. Repeated `SIGNED_IN` intentionally continues through verified recovery; it has not been broadly rewritten.
- After: memory-only URLs are keyed by **account + bucket + path**, kept for the existing one-hour lifetime and refreshed within the final minute. Concurrent requests share an in-flight result. Failed resolutions can retry. The bounded cache clears on sign-out/account change and invalidates pending cache repopulation. Bearer URLs are never persisted to local/session storage. New avatar uploads use a new path, so an avatar change does not reuse an old cached object.
- After: a refreshed token for the same account updates the session without advancing hydration generation/version or reloading profile/library. A different account retains the original reset/verification path. This removes redundant refresh-triggered queries; it is not a general cache for library mutations.
- Supabase documents that unique signed tokens create separate cache entries; exact URL reuse lets subsequent requests hit the same entry. The project is on Free, while Smart CDN is enabled automatically only on Pro and above. Recent logs nevertheless expose `cf_cache_status` and show only MISS for private image GETs. The safe client cache should reduce token churn and allow browser reuse without weakening bucket privacy. [Official signed-URL cache behavior](https://supabase.com/docs/guides/storage/cdn/smart-cdn).
- Request reduction under a repeat hydration within the cache lifetime: **N cover signing requests plus one unchanged avatar signing request become zero** after initial resolution. Two concurrent requests for one path become one signing operation. Same-account token refresh avoids the three library queries (books/tags/categories), profile query and associated signing calls. Tests measure these operations; actual GB saved remains unknown until deployed traffic is measured.
- Existing covers already use native lazy loading with async decoding: the first six library covers are eager, remaining covers lazy. Dimensions are preserved. Browser lazy loading may fetch nearby offscreen content. No additional lazy-loading change was necessary.
- No library polling, `setInterval`, focus/visibility refetch loop or Supabase Realtime data subscription was found. The authentication subscription is cleaned up on unmount. Admin focus authorization checks are separate safeguards.
- Library queries return books plus tags/categories needed by editing/export. Profiles already select required columns. Base book JSON averages ~494 bytes (~338 KB for all 685 rows before joins); this is not an HTTP payload measurement. No clearly large unnecessary field justified narrowing these queries. Mutation-return payloads were retained where application state needs them. No speculative query/schema refactor was made.
- Server search metadata cache reads selected metadata fields when configured; it does not serve stored cover image bytes. Existing cover-import handler verifies the authenticated owner. Feedback detail operations are owner guarded and disabled in this deployment.
- RLS is enabled on books, profiles, tags and categories; private books/profiles policies restrict reads to the authenticated owner, and Storage folder policies restrict private objects to their owner. No public cover/avatar bucket or anonymous private-data enumeration policy was found. Signed downloads legitimately may have no Auth header because the signed token authorizes them; that alone is not abuse.
- No new cover-backup feature was implemented. **The baseline already contains an external-cover import-on-save helper and /api/book-cover/import route.** They were not introduced, modified or exercised in this pass; this distinction matters when reviewing the planned feature pause.

## Feedback UI polish

The header changes from floating icon/eyebrow/title stacked vertically to a compact eyebrow followed by **44-pixel icon beside title and explanation**. Bug and idea glyphs both use 23-pixel optical sizing. Form layout remains intact.

The existing Delete Book `ConfirmDialog` has been extracted into a shared component. Feedback uses its same destructive `danger-button`, neutral `ghost-button` and actions, hosted in a smaller native top-layer dialog above the still-mounted form. Discard closes the draft; Keep Writing preserves title, description, optional fields and the selected screenshot. Escape dismisses the confirmation and restores focus.

Forms use `noValidate`. Trimmed title/description minimums and optional/attachment limits produce small inline errors, accessible descriptions and a subtle border. Corrections remove errors without shifting focus. Server-side validation remains authoritative. Success toasts remain short and use the existing toast system.

Delete toast: **Book removed from your shelf.** Added translations for English/Turkish/German. The literal-key audit also found and fixed `confirmDeleteBulkMessage` in all three languages. Localization architecture is unchanged.

## Feedback backend remains paused

`supabase/migrations/20260916161658_feedback_owner_admin.sql` remains unapplied to every hosted database. `LIQUID_BOOKSHELF_FEEDBACK_ENABLED` remains disabled; missing backend setup cannot enable writes. Production is additionally blocked by the existing environment gate. The owner UUID was not guessed or exposed. Backend/RLS authorization and screenshot isolation tests run with isolated fixtures/PGlite, not writes to hosted Supabase.

## Verification and limitations

- 81 deterministic regressions passed: feedback submission/authorization, actual migration RLS, screenshot isolation/type checks, modal/menu dismissal, auth/session, search, and new cache/refresh/validation tests.
- 40 isolated component browser checks passed at phone widths 390/393/430, tablet 820 and landscape 844: light/dark, real layered discard popup, screenshot/field preservation, inline validation, retries, duplicate prevention, unchanged URL/history, scrolling restoration and outside dismissal.
- `pnpm run lint`: passed. `pnpm run build`: passed. `pnpm run test:search`: passed against the local built app. `pnpm audit`: no known vulnerabilities.
- Browser success/error submissions use explicit mock responses because hosted feedback is disabled. Real hosted admin and submissions cannot be acceptance-tested without an approved Preview database and owner setup. Physical iPhone Safari/on-screen keyboard behavior remains a manual check.
- Production/main, hosted Supabase schema, bucket privacy and contents, Search implementation and frozen backup remain untouched. No tag/release, merge or roadmap-shipped update was performed. Optimizations do not reduce past billed usage or affect Production until a later approved rollout.
