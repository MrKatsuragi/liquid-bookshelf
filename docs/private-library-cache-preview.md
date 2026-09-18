# Discovery, Daily Pick and private browser cache — Preview review

## Discovery and detail

The discovery stage spans the full library content width. The centered front face remains at most 652px, roughly 2.5 medium-card widths. Its faded side faces connect behind it: left rotates -28° around the inner/right edge, right +28° around the inner/left edge. Rendered side slices expose within the requested 20–30% of the rotated face width; offsets compensate for the rotation, rather than measuring only the untransformed box. Both themes have a distinct tinted stage. All three faces reuse the same selected book and image cache entry. This is a visual demo, not a carousel.

An unmatched Book Detail shows a centered, 240px minimum-height Community empty state with a 20px heading: “Community ratings aren’t available for this book yet.” The explanation says the manual book/no recognized ISBN cannot yet be matched to a public book page. Existing canonical identity rules remain unchanged; supplying valid ISBN/provider/complete edition identity restores the normal Community view when reopened. Dynamic community content is not cached with private library data.

Dirty Edit close offers only Discard (left/red) and Cancel (right/neutral). Cancel retains all draft values. Discard restores the saved book in Book Detail. The ordinary Save action remains in the editor.

## Daily lock

`daily` stores `{user_id, local_date, selected_book_id}`, indexed by authenticated UUID and local calendar date. Today’s stored ID remains fixed across library additions, unrelated deletions, metadata/read edits, presentation changes, reload and browser reopen. Rendering reads current metadata from that ID. Deleting the actual selected book chooses and stores one surviving replacement. Tomorrow waits for the current server manifest before making a new selection and excludes the actual stored yesterday ID if the eligible unread pool has alternatives. With only one unread book, unread-first selection intentionally takes precedence over avoiding a repeat. With no unread books, selection uses all eligible books; an empty library has no pick. Today/yesterday records are retained, older daily records are pruned.

## IndexedDB and authentication

Database `liquid-bookshelf-cache`, schema version 1, has `books`, `library`, `images` and `daily` stores, each indexed by user UUID. `library` stores tags/categories and sync/version metadata. Book metadata is explicitly allowlisted; display signed URLs, tokens, community records and admin feedback are excluded. Images are Blob records, not base64/localStorage data or permanent public URLs. No service worker was added.

A fresh Supabase `auth.getUser()` must validate the matching UUID before creating a cache scope. Every async read/write/image result checks the live UUID and authentication generation again. No cached library renders on the signed-out screen. Logout revokes runtime Blob URLs and clears in-memory books/tags/categories, leaving persistent local data intact. Account switching invalidates old pending work before opening the other user namespace. Browser storage is a performance cache, not an alternative login method; it is not encrypted storage.

Settings → Cached data → Clear cached library data requires confirmation and clears only the current user’s metadata, cover blobs and avatar blobs on this device. Server records are unchanged; the currently displayed library stays usable. Today’s functional selection lock is retained to avoid reshuffling it. Next login repopulates cleared metadata/images. Ordinary logout never silently clears this cache.

Private covers/avatars use stable `(user UUID, bucket, immutable path, version)` identity. Current uploads create unique paths; title/read/profile text edits do not invalidate image content. A cache hit resolves a local Blob URL before signing or downloading. Simultaneous library/detail/discovery requests share one pending job and one Blob URL. External legacy covers also store CORS-readable image blobs under a stable external-covers URL identity, without a signing call. If a remote provider forbids cross-origin reads, the existing native image/HTTP-cache flow remains the fallback. Temporary upload previews and signed URLs are excluded. Offscreen covers remain lazy. Changed/deleted cover paths are evicted individually; avatar changes evict only the old avatar. Persistent images are bounded to 500 objects/150 MiB per user, including on each write; individual blobs above 12 MiB are not stored. Storage denial, incompatible/corrupt metadata or quota failures fall back to the authenticated Supabase/signed-image flow. Browsers can evict local storage under pressure; the server remains authoritative.

## Incremental sync

After authenticated cached rendering, a paginated 500-row manifest loads `id,updated_at,cover_path,cover_url,book_tags(tag_id),book_categories(category_id)`. User-owned tag/category dictionaries also page in 500-row batches and load alongside it to detect renamed metadata and changed relations. Full rows load only for new/changed IDs, in batches of 100. Server IDs remove deleted local records. An unchanged manifest loads no full book rows. Mutations update React state and only changed IndexedDB records; server-returned `updated_at` is retained for status/read/lending/cover changes so the next login does not need to rediscover its own update.

## Measured local verification

The real BookshelfApp integration fixture uses two synthetic private-cover books plus one private avatar, with a temporary fake Supabase client restored in `finally`. Initial login: 2 full book rows, 1 manifest, 3 URL signing calls, 3 image downloads. Unchanged second login and full browser close/reopen: 0 full rows, 1 manifest, 0 signs and 0 image downloads. That is a reduction from 2 cover + 1 avatar downloads to zero. Cached books render while an intentionally delayed manifest is still pending. Separate three-book cache tests measure 3→0 full rows and 3→0 signs/downloads; one changed cover causes only 1 changed-row fetch and 1 image resolution/download. These are controlled local counts, not claimed measurements from a real hosted account.

Browser tests cover account isolation, failed auth, browser reopen, clearing cache, schema-corruption fallback, unavailable IndexedDB, cache bounds, same-day locks and deletion replacement, responsive themes, shared covers and backward side faces. WebKit uses iPhone device settings; it is automated WebKit testing on Windows, not a physical iPhone Safari test. The phone-accessible Preview remains the manual real-device review step.

Run deterministic checks with `node --test scripts/*.test.mjs`. Run browser suites sequentially because their temporary page/client fixtures must not overlap. `scripts/private-cache.browser.mjs` and `scripts/cache-app.browser.mjs` accept `FEEDBACK_BROWSER_CLI`, or `WEBKIT_MODULE` pointing to an isolated Playwright/Playwright-core runtime. No Playwright application dependency was added. Synthetic persistent browser profiles are stored under `.git` and are never committed/deployed.

## Final verification

125 deterministic tests and 549 browser checks passed: 397 Chromium checks (cache/discovery 113, real-app cache/auth 39, book experience 115, Daily Pick 27, feedback 45, toolbar/menu 52, login 6) and 152 WebKit checks (113 cache/discovery +39 real-app cache/auth). The real-app fixture includes 1,001 tags to verify pagination and the final linked tag. Lint and optimized build passed; dependency audit reported no known vulnerabilities. The unchanged live Search v3 benchmark passed 44/44 cases, with Google rate-limited and other providers returning usable results. Hosted metadata caching was disabled only in a temporary test fixture during this benchmark, then restored. No hosted Supabase migration or Storage operation was performed.

## Manual phone/desktop review

1. Sign in; inspect the full-width discovery stage and centered front card in light/dark on iPhone, iPad and desktop. Open Today’s Pick, Edit, type, close, Cancel, then close and Discard.
2. Add/edit/delete a different book; refresh and close/reopen the browser. Today’s ID must remain the same; its metadata should update if edited. Delete that selected book to permit a replacement. Tomorrow should use the current library and avoid yesterday when unread alternatives exist.
3. Sign out and verify no cached cards appear before login. Sign in again, then switch accounts. Check the Network panel and development cache counters if running locally.
4. Confirm Settings cache clear affects only this device/account and leaves server books intact. Test restricted/private browsing storage; caching may be unavailable, but the library should still work.
5. Open unmatched manual detail, then supply a valid ISBN/save/reopen to check normal Community identity detection. Community writes remain disabled until the separately approved migration/environment setup.

## Safety

No Supabase migration or hosted RLS/Storage policy changes are required for this task. Existing feedback/community migrations are unchanged and unapplied. Production, main, release tags and the frozen E: backup archives are outside this Preview change. Direct CLI Preview deployment requires no GitHub push.
