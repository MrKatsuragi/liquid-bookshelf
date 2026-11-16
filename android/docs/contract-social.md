# Social contract (Friends, Inbox, Share, per-friend library sharing)

Source of truth: code. Paths relative to repo root, `file:line` refs. "unclear" = not determined.
There is NO realtime/websocket/polling, and NO comments/thread on a share (a share has one optional `message`). See section 9.

## 0. Architecture summary
- The browser talks to the site's `/api/social` (Next route, `app/api/social/route.js:7-9`) for everything social, never directly to social tables/RPCs (the route calls Supabase with the user's session client). Images via `/api/social/image` (`app/api/social/image/route.js`).
- Client state machine: `lib/social/live.js` (`createLiveSocial`), hook `components/live-social.js`, UI `components/preview-social.js` (`PreviewSocialPanel`, `SocialToolbar`), wired in `components/bookshelf-app.js:3218-3226`.
- Demo mode (`lib/social/preview.js`, `usePreviewSocial`) exists: fictional readers, local only, used on Preview/dev when live social is off. IGNORE for Android.
- Native Android note: the route authenticates with Supabase auth COOKIES (`@supabase/ssr`, cookie `sb-<project-ref>-auth-token[.N]`); there is no `Authorization: Bearer` support in app/lib (grep found none outside cron/worldcat). Native options: (a) send those cookies plus an `Origin` header yourself (POST requires Origin == site origin), or (b) reimplement the same RPC calls directly against Supabase with the user's JWT (RPCs are `security invoker`, granted to `authenticated`; section 3). Which the owner wants: unclear (decision needed). Covers/avatars of others have no direct-storage path, see section 3.

## 1. /api/social (`lib/social/backend.js` `handleSocialRequest`)

### 1.1 Common rules
- Runtime nodejs. All responses (`json()` backend.js:7) carry `Cache-Control: private, no-store`.
- Feature flag (`lib/social/request.js:2-10` `socialBackendEnabled`): env `LIQUID_BOOKSHELF_SOCIAL_ENABLED==='true'` required. On Vercel Preview/Production the flag alone enables it. Otherwise only when Supabase URL host and request host are localhost/127.0.0.1/[::1], NODE_ENV=development, no VERCEL_ENV. Disabled => HTTP 503 `{"available":false,"error":"Social backend is not enabled."}` (backend.js:13). Project notes say Production got the flag with v3.0.0; not verified in Vercel.
- POST requires header `Origin` exactly equal to the request URL origin, else 403 `{"error":"Request denied."}` (backend.js:14).
- Auth (`lib/server/social-session.js:5-10`): server `createServerClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)` reading Next `cookies()`, then `client.auth.getUser()` (validated against Supabase Auth). No client/user => 401 `{"error":"Sign in required."}`.
- Only GET and POST are exported; the 405 `{"error":"Method not allowed."}` branch (backend.js:45) is effectively unreachable.
- Error mapping (backend.js:53-58): `SocialInputError` => 400 `{error:<message>}`; Postgres code `42501` => 403 `Action unavailable.`; `22023` => 400 `Invalid recipient.` (this one message is used for ALL 22023 errors, including invalid selection, invalid share, changed send payload); `P0001` => 429 `Please try again later.` (daily limits); anything else => 503 `Social backend is awaiting setup.`
- UUID regex used everywhere: `/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i`.
- Identity object (`publicIdentity` backend.js:5): `{id: user_id, username: username||'Reader', avatarId: profile_avatar_id||''}` plus, after hydration, `avatarUrl` (`/api/social/image?kind=avatar&target=<id>`) and `avatarVersion` (32-hex md5) when the user has an uploaded avatar (`lib/social/assets.js:27`). `avatarId` is a preset avatar id string; mapping lives outside my files (unclear).

### 1.2 GET (200 JSON unless error)
Dispatch order: `view=inbox` > `library` param present > `q` param present > default (friends dashboard).
Cursor params on any GET: `before` (ISO timestamp, regex `YYYY-MM-DDTHH:MM:SS[.1-6 digits](Z|±hh:mm)`, real calendar date, year>=1) and `beforeId` (uuid). BOTH required together, else 400 `Invalid page` (`lib/social/pagination.js:3-13`). Keyset order `created_at desc, id desc`; filter `created_at < before OR (created_at = before AND id < beforeId)` (pagination.js:14). Reuse the strings from the previous `next` verbatim (microsecond precision matters).

**a) `GET /api/social?view=inbox[&before&beforeId]`** pending recommendations (backend.js:19-22)
- Query: table `book_shares` select `id,sender_user_id,message,created_at,book_share_items(position,book)`, `recipient_user_id=me`, `status='pending'`, page size 20; `count:'exact'` only on the first page.
- Response: `{recommendations:[{id,sender_user_id,message,created_at,book_share_items:[{position:int 1..20, book:{sourceBookId,title,author,isbn,publisher,language,publication_year,media_type,series,issue_number, cover_url?, cover_version?}}]}], users:[identity], total:int|null (null on cursor pages), next:{before,beforeId}|null}`.
- The `book` jsonb snapshot keys are written by `social_private.send_share` (`20261001061136_book_sharing_foundation.sql:44-45`): `sourceBookId, title(<=300), author(<=300), isbn(<=64), publisher(<=200), language, publication_year, media_type, series(<=500), issue_number`. `cover_url` = `/api/social/image?kind=share&target=<shareId>&position=<n>` and `cover_version` are ADDED by `hydrateSocialImages` only when the source book has a cover.
- `next` is non-null iff 20 rows returned and (total unknown or total>20) (pagination.js:15).
- Client mapping (live.js:25): item -> `{id, senderId, createdAt, message, books:[book sorted by position, each with local id = shareId+':'+position, sharePosition=position, tags:[], categories:[]], book:books[0]}`. Client total = server `total` on first page; `inboxNext` set null once loaded count >= total (live.js:27).

**b) `GET /api/social?library=<friendUuid>[&before&beforeId]`** friend's library page (backend.js:23-29)
- Validation: friend uuid, cursor both-or-neither, uuid, looser timestamp regex => else 400 `Invalid library page`.
- RPC `social_friend_library(friend_id, before_created, before_id)`; up to 40 rows `{id,title,author,is_read,status(text),created_at}` ordered created_at desc,id desc.
- Response: `{books:[{id,title,author,is_read,status,created_at,cover_url?,cover_version?}], readOnly:true, next:{before:last.created_at,beforeId:last.id}|null}`; `next` non-null iff exactly 40 returned. `cover_url` = `/api/social/image?kind=library&target=<friendId>&book=<bookId>`.
- Denied (not accepted friends, library not visible to me, or self) => RPC raises 42501 => HTTP 403 `Action unavailable.`; the UI shows "This reader keeps their shelf private." for any 403 (live.js:37).
- Only these 6 book fields are exposed (no tags, notes, isbn, media_type...).

**c) `GET /api/social?q=<text>`** search readers (backend.js:30-36)
- Validation: trimmed, length 3..32, regex `^[\p{L}\p{N}_.-]+$` (unicode), else 400 `Enter at least three username characters.`
- RPC `social_search_readers(query)`: prefix match `lower(username) LIKE lower(query)||'%'` (LIKE metachars escaped, `social_foundation.sql:60-66`), excludes self, order `lower(username), user_id`, max 20.
- Response: `{users:[identity+avatarUrl?], friendships:[{id,status:'pending'|'accepted',requester_user_id,recipient_user_id}]}`; friendships only for results that already have a row with me (recipient_user_id computed as the other side).
- Client debounce 300 ms, aborts in-flight (live.js:40-43); only active while the Friends panel is open and the query is non-empty.

**d) `GET /api/social` (optional `before/beforeId`)** friends dashboard (backend.js:37-43)
- Query `friendships` (RLS: only rows where I am a participant) select `id,requester_user_id,recipient_user_id,status('pending'|'accepted'),created_at,accepted_at`, order created_at desc,id desc, limit 40. Accepted, pending-incoming and pending-outgoing are all in this one list.
- Parallel extras: `social_identities(user_ids)` for the other sides; `social_preferences.library_visible` for me (legacy global switch; its error aborts the request); `library_shares(friend_user_id,visible)` where owner=me for these friends (error swallowed => treated empty); on the first page only, `book_shares(sender_user_id,recipient_user_id,created_at,responded_at)` ordered created_at desc limit 200 (RLS-limited to my own; error swallowed).
- Response: `{friendships:[...], users:[identity], libraryShares:{<friendUserId>:bool}, lastActivity:{<friendUserId>:ISO-string}, next:{before,beforeId}|null}`; `next` non-null iff 40 rows.
- `libraryShares[friendId]` = explicit `library_shares.visible` for (me -> friend) if a row exists, else my legacy `social_preferences.library_visible`, else false (`libraryShareMap` backend.js:63-66). Meaning: "do I show MY library to THIS friend".
- `lastActivity[friendId]` = max (string compare) of friendship `accepted_at`,`created_at` and share `created_at`,`responded_at` where that friend is the counterpart (`socialLastActivity` backend.js:78). First page only; later pages merge.
- Client derivation (live.js:19): other = the non-me user; `relationships[otherId]=friendship.id`; `status==='accepted'` => friends; else `recipient_user_id===me` => incoming requests; else sent requests. Pages merge by friendship id.

### 1.3 POST
JSON body, `Content-Type: application/json`, max 4096 bytes (content-length>4096 or streamed >4096 => 400 `Request too large`; non-JSON => 400 `Invalid request`; no body => 400 `Missing request`). `action` must be one of `request, accept, ignore, cancel, remove, privacy, send-share, ignore-share, accept-share` else 400 `Invalid action` (request.js:1,18). Success is always `200 {"result": <data>}`.

| action | body (besides `action`) | validation error | server effect | `result` |
|---|---|---|---|---|
| `request` | `targetId` uuid = the OTHER USER's id | `Invalid target` | RPC `social_friendship_action(action:'request', target_id)`; then best-effort upsert `library_shares(owner=me, friend=target, visible=true)` with ignoreDuplicates | friendship uuid |
| `accept` | `targetId` uuid = FRIENDSHIP id (not user id) | `Invalid target` | same RPC `action:'accept'`; then best-effort default-share upsert for the requester | friendship uuid |
| `ignore` | `targetId` = friendship id | `Invalid target` | RPC deletes a pending incoming request (recipient only) | friendship uuid |
| `cancel` | `targetId` = friendship id | `Invalid target` | RPC deletes a pending outgoing request (requester only) | friendship uuid |
| `remove` | `targetId` = friendship id | `Invalid target` | RPC deletes an accepted friendship (either party) | friendship uuid |
| `privacy` | `targetId` = FRIEND USER id, `visible` boolean | `Invalid visibility` | upsert `library_shares {owner_user_id:me,friend_user_id:targetId,visible,updated_at}` onConflict `owner_user_id,friend_user_id`, `.select('friend_user_id,visible').single()` | `{friend_user_id, visible}` |
| `send-share` | `recipientId` uuid, `bookIds` uuid[] (1..20, deduped server-side), `message` string (<=400 after no trim check; trimmed server-side; `""` allowed; must be a string), `idempotencyKey` uuid | `Invalid share` | RPC `social_send_share(recipient_id, book_ids, note, idempotency_key)` | share uuid |
| `ignore-share` | `targetId` = share id | `Invalid target` | RPC `social_ignore_share(share_id)` | share uuid |
| `accept-share` | `targetId` = share id; optional `positions` int[] (each 1..20, non-empty, max 20, deduped) or `null`/omitted = all | `Invalid selection` (positions), `Invalid target` | RPC `social_accept_share(share_id, positions)`, then durable cover copy (section 6) | object below |

Details:
- Friendship RPC (`20261001055618_social_foundation.sql:30-52`): `request`: self or target without non-empty username => 22023 (HTTP 400 `Invalid recipient.`); if ANY friendship row (pending or accepted, either direction) exists it is returned unchanged (idempotent; a reverse-direction pending request is NOT auto-accepted); daily limit 20 requests per user per `current_date`, the 21st => P0001 => 429 `Please try again later.`. `accept`: recipient only; pending->accepted, `accepted_at=now()` (idempotent if already accepted). Not a participant / row gone / wrong role / illegal transition => 42501 => 403 `Action unavailable.`.
- No blocking feature exists (no block table/action found by grep of migrations and lib/social). `remove` deletes the friendship row; sent shares are not deleted; `library_shares` rows are not deleted (access needs an accepted friendship, so it stops).
- `send-share` RPC chain (`20261001150928_social_send_idempotency.sql`): `send_share_once` takes an advisory lock on `(actor,key)`, stores `{recipient,books,note}` in `social_private.share_sends`; same key + same payload => returns the SAME share id (no duplicate); same key + different payload => 22023 `Send request changed` (HTTP 400 `Invalid recipient.`); stored share vanished => 42501. Then `send_share`: needs accepted friendship else 42501 `Friend unavailable`; all books owned by caller else 42501 `Book unavailable`; 1..20 distinct ids else 22023 `Invalid share`; daily limit 10 shares per user per day (counts shares, not books) else P0001 => 429. Snapshot positions follow the order of `bookIds`.
- Client idempotency (live.js:48-50): key = `crypto.randomUUID()`, reused while the same body fingerprint (recipient+books+message) is retried; reset after success and whenever a share/pick-book panel is opened. Android: one UUID per user-intended send, reuse on network retry.
- `accept-share` result (`social_private.accept_share` as replaced by `20261001185321_social_acceptance_response_recovery.sql`): `{added:[<full public.books row as JSON>], recovered:[<books rows>], duplicates:int, alreadyProcessed:bool}` (after server cover step, `added/recovered` items may have updated `cover_path`,`cover_url`,`updated_at`, plus `social_cover_url`,`social_cover_version`).
  - Share not found / not mine / status `ignored` => 42501 => 403 `Action unavailable.`.
  - Status already `accepted` => no writes; `{added:[],recovered:[books still existing that the earlier acceptance created or matched],duplicates:0,alreadyProcessed:true}`.
  - Else for each selected item (by position): canonical key `social_private.book_key(isbn,title,author,publisher,language,publication_year,media_type,series,issue_number)` (valid ISBN-10/13 => `isbn13:<13 digits>`; else if title non-empty => `metadata:`+sha256 of 8 normalized fields; else NULL => 22023 `Invalid book identity`). If the recipient already has a book with the same `social_canonical_key` (earliest by created_at,id) => counted in `duplicates`, nothing inserted; else INSERT (section 5.5). Writes `social_private.accepted_items(share_id,position,recipient_user_id,book_id)` for every selected item (new or existing book id). Finally share `status='accepted', responded_at=now()`. The WHOLE share becomes accepted even if only a subset was chosen; unchosen items cannot be added later.
  - Positions not present in the share => 22023 => HTTP 400 `Invalid recipient.` (misleading text).
- `ignore-share`: sets `status='ignored', responded_at=coalesce(responded_at,now())` for my pending/ignored share; an accepted share => 42501 (403). Ignored shares leave the Inbox; no undo.

## 2. /api/social/image (`lib/social/image.js`, route `app/api/social/image/route.js`)
- GET only. Same feature-flag gate => 503 `{error:"Social backend is not enabled."}`. Errors are JSON `{error:<string>}` with `Cache-Control: private, no-store`.
- Query: `kind` in `avatar|library|share|accepted`; `target` uuid required; `kind=library` also `book` uuid; `kind=share` also `position` (regex `^\d{1,2}$`, 1..20). Else 400 `Invalid image.`
  - `avatar`: target = user id. Any signed-in reader may fetch any user's avatar (`20261102180000_public_social_avatars.sql`).
  - `library`: target = friend user id, book = book id; needs accepted friendship + `library_visible_to(owner=target, reader=me)`.
  - `share`: target = share id, position; I must be the recipient; status pending or accepted.
  - `accepted`: target = MY book id with `recommendation_source='friend'`; resolves to the sender's source book cover via `social_private.accepted_items`.
- Auth: same cookie session (no user => 401 `Sign in required.`). Authorization is then done with the SERVICE-ROLE client (server only) via RPC `social_asset(reader_id,kind,target_id,book_id,item_position)` (service_role only).
- Responses: 200 raw image bytes, `Content-Type` image/jpeg|png|webp, `Content-Length`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`. Caps: avatar <=1 MiB, covers <=5 MiB (non-avatar images are re-encoded by `optimizeCover`; output must be jpeg/png/webp). 404 `Image unavailable.` (no image, bad path, wrong type, too large); 403 `Image unavailable.` (RPC 42501); 503 `Social backend is awaiting setup.` (no service key) or `Image unavailable.` (other errors / no optimizer).
- Revisions (`lib/social/assets.js`): the metadata routes call RPC `social_image_revisions(refs jsonb)` (<=500 refs; each `{kind,target,book?,position?}`; returns the same refs + `revision` 32-hex md5 or null). Revision is attached as `avatarVersion` / `cover_version` / `social_cover_version` only if it matches `^[a-f0-9]{32}$`. The URL itself carries no version param; how the web client uses the version for caching: unclear (renderAvatar/renderCover not read).

## 3. Direct Supabase usage
The web BROWSER makes no direct social table/RPC calls (no `.rpc(`/`from('friendships')` in components; social goes through `/api/social`). Operations a native app could call directly with the user JWT (all granted to `authenticated`, RLS on):
RPCs (public wrappers, `security invoker`, delegating to `social_private.*` security definer):
- `social_friendship_action(action text, target_id uuid) -> uuid` (action: request|accept|ignore|cancel|remove)
- `social_search_readers(query text) -> table(user_id uuid, username text, profile_avatar_id text, friendship_id uuid, friendship_status text, requester_user_id uuid)`
- `social_identities(user_ids uuid[]) -> table(user_id, username, profile_avatar_id)` (<=100 ids; only people related to caller via friendship or share; never self; unknown ids silently omitted)
- `social_send_share(recipient_id uuid, book_ids uuid[], note text, idempotency_key uuid) -> uuid` (the 3-arg version was revoked from `authenticated`)
- `social_ignore_share(share_id uuid) -> uuid`
- `social_accept_share(share_id uuid, positions integer[] default null) -> jsonb`
- `social_friend_library(friend_id uuid, before_created timestamptz default null, before_id uuid default null) -> table(id uuid, title text, author text, is_read boolean, status text, created_at timestamptz)` limit 40 (latest definition in `20261104120000_per_friend_library_sharing.sql:36`)
- `social_image_revisions(refs jsonb) -> jsonb`
- `social_asset(...)`: service_role only, NOT callable from a device.
- `social_search_users(query)` exists (older) but backend uses `social_search_readers`.
Tables (RLS):
- `friendships(id, requester_user_id, recipient_user_id, status 'pending'|'accepted', created_at, accepted_at)`; select only (participants); all writes via RPC. Unique per unordered pair.
- `book_shares(id, sender_user_id, recipient_user_id, message text<=400 default '', status 'pending'|'ignored'|'accepted', created_at, responded_at)`; select for participants.
- `book_share_items(share_id, position smallint 1..20, book jsonb)`; select for share participants.
- `social_preferences(user_id pk, library_visible bool default false)`; legacy global switch; own row select/insert/update.
- `library_shares(owner_user_id, friend_user_id, visible bool, updated_at)` pk (owner,friend); owner-only select/insert/update; no delete (`20261104120000_per_friend_library_sharing.sql`).
Storage: private buckets `book-covers` and `avatars` (path starts `<ownerId>/`). Friends get no storage policy; other people's images are only reachable through `/api/social/image` (a native app needs that route or a new endpoint).
Realtime: NONE. grep for `.channel(`, `postgres_changes`, `realtime` in app/components/lib: no matches; no channel names/tables/events exist. Whether older migrations add tables to the `supabase_realtime` publication: not checked in the social migrations (none of the social migrations mention it).

## 4. "Live updates"
No push/polling. Data refreshes only: (1) on sign-in once `authReady && hydrationState==='ready'` (`setAccount` -> `load()` = friends dashboard + inbox page 1 in parallel, live.js:31,63; `components/bookshelf-app.js:3222`), (2) after every successful friendship/privacy action (`dashboard()` re-fetch for friendship actions, live.js:60), (3) local patching after share actions (section 5), (4) a `refresh` method exists (live.js:64) but I found no UI use (not exhaustively checked). The badge count therefore stays stale until reload or next action. No push notifications. Project rule: do not add polling or tab-focus full reloads.

## 5. UI behaviour and state rules

### 5.1 Entry points / navigation
- Toolbar (`SocialToolbar`, preview-social.js:16): buttons Friends ("Friends"), Inbox (bell; aria "{n} notifications"/"1 notification" or "Inbox"), a compact hub button ("Reading together") on narrow layouts. Phones (<=800px): bottom bar Home, Friends, round Add, Inbox, You (`components/mobile-tab-bar.js`); computers: `components/desktop-shell.js`. Panels are overlays (`kind`: `friends`, `inbox`, `hub`, `share`, `pick-book`, `library`); `open` pushes onto a stack, `back()` pops, `close()` clears. X always closes everything; a Back chevron shows when the stack is non-empty; Escape = back if nested else close.
- Hub panel "Reading together": cards Friends ("Readers, requests and private shelves"), Inbox ("{count} notifications"), Share books ("Books → Friend → Send").
- Badge: `count = inboxTotal + requests.length` (pending recommendations + incoming friend requests; sent requests not counted) (`components/live-social.js:12`). Text `count>9 ? '9+' : String(count)` (`socialBadgeText`, preview-social.js:16); hidden when 0.
- Other entry: profile pages dispatch shell events (`SHELL_OPEN_EVENT`: kinds `friends`, `inbox`, `pick-book`{friendId}, `unfriend`{userId,username}) (bookshelf-app.js:3243-3257). Unfriend from a profile shows a confirm (`profileUnfriendConfirm`, button `profileUnfriend`, strings not read) then `remove-friend` and a `FRIENDSHIP_CHANGED_EVENT`. Profile pages themselves (`reader_profile` RPC, `/api/profile/*`) are another contract.

### 5.2 Friends panel (title "Friends")
- Search box: label "Add Friend · username only", placeholder "Search by username...". Non-empty query shows section "Matching readers": "Looking for readers…" while loading; "Enter at least three username characters." if <3 chars; "No matching readers." if none. Each result: avatar+username (link to `/u/<username>` via `profilePath`) and a button: already friend => badge "Friend"; they requested me => "Accept request" (accept); I requested => "Cancel Request" (cancel); none => "Add Friend" (request).
- Empty query: section "Your friends" with count (+" loaded" when more pages), sort toggle (aria "Order friends") "Recent" (default; `lastActivity` desc then username) / "A–Z" (username, `localeCompare` base sensitivity); toggle shown only if >1 friend. Each friend row: avatar+name (opens profile), a switch button "Shared"/"Hidden" (aria "Show my library to {name}"; action `privacy` with `!current`; disabled while loading/busy), "View Library" (to `/u/<username>`, or in-panel `library` panel when no profile path), "⋯" menu (aria "More for {name}") with "Share books" (opens `pick-book`, friend locked) and "Unfriend".
- Unfriend confirm: title "Remove {name}?", body "{name} will no longer be able to access your shared library or receive books from you.", buttons "Remove Friend" (danger; action `remove` with the friendship id `relationships[friendUserId]`) and "Cancel".
- Section "Sent requests" (+count): profile link + "Cancel Request".
- "Load more readers" (`loadFriends`) when `friendsNext` set; next page = 40 more friendship rows.
- New friendship default: when I send a request or accept one, the server upserts `library_shares(me->friend, visible=true)` ignoring duplicates (backend.js:51,67-75), so new friends can see my library until I toggle it. Legacy friendships without a row follow `social_preferences.library_visible` (default off). Note the sender of a request shares by default immediately, before acceptance (access still needs an accepted friendship).
- Friend library panel (`kind:library`, fallback view): title "{name}’s library"; "Read-only library · {count} books loaded"; "Browse their books. Only this reader can edit their shelf."; "Opening their shelf…"; grid of cover/title/author + Read/Unread badge; "Load more books" (40/page); 403 => lock + "This reader keeps their shelf private."; other errors show the server message.
- Visibility rule (`social_private.library_visible_to(owner,reader)`): accepted friendship AND `coalesce(library_shares.visible for (owner,reader), social_preferences.library_visible of owner, false)`.

### 5.3 Inbox panel (title "Your reading inbox")
Two item kinds:
1. Incoming friend requests (section "Incoming requests" + count): row = sender avatar/name (profile link) with "Accept" (UI action `accept-request` -> POST `accept` with friendship id) and "Ignore" (`ignore-request` -> POST `ignore`). Pressed button shows busy dots; other buttons disabled until response. Source: friendships `status='pending'` and `recipient_user_id=me` from the dashboard pages loaded so far.
2. Book recommendations (section "Books made them think of you" + total): card per pending `book_shares` row: sender avatar+name (profile link), caption "recommended a book" / "recommended {count} books", optional message shown as `“message”`, book summaries (cover, title, author, small text "Already on your shelf" if a book with the same canonical key is already in my library or suggested list, else "Unread + Suggested"). The client duplicate check uses `sameCanonicalBook` (`lib/community/model.js` `canonicalBook`: ISBN13, provider ids or 5-field metadata key) while the server dedupes authoritatively by `social_canonical_key` (the two keys are not identical). Layout is a list when >=5 books else grid.
   Actions: "Add All" (accept-share, positions null); "Choose Books" (shown only if the bundle has >1 book): per-book checks (pre-checked = non-duplicates; duplicates disabled), then "Add {count} Selected" (accept-share with chosen `sharePosition`s) and "Cancel"; "Ignore" (ignore-share).
   "Load more recommendations" when `inboxNext`; empty state "You’re all caught up".
- After accept-share success: item removed locally, `inboxTotal` decremented (min 0), `added`+`recovered` books merged into the library state by id, notice "Added {n} books to your shelf · UNREAD + SUGGESTED." (singular "Added 1 book to your shelf · UNREAD + SUGGESTED."); if none added and `alreadyProcessed` => "Recommendation already accepted."; else "Already on your shelf." After ignore-share: item removed, "Recommendation ignored." Neither refetches the inbox (`inboxSequence++` cancels in-flight loads).
- While any action is in flight (`state.busy`) further actions are ignored (live.js:46).

### 5.4 Share flow (panel `share` from a book menu / Book Detail / Select mode, or `pick-book` with `friendId` from a friend row or profile)
- If books are pre-provided the flow starts at step 2. Step bar labels "Books", "Friend", "Send"; dots are clickable once earlier steps are filled.
  1. "Choose Books": multi-select from MY library; counter "{n} books selected" / "1 book selected".
  2. "Choose a friend": single-select among friends (order per Recent/A-Z; default Recent); "Load more readers" if more pages.
  3. "Check and send": shows friend + books, textarea label "Add a personal note", placeholder "Add a message (optional)…", maxLength 400; "Add more books" if books were locked.
- Footer: "Selected" summary; "Previous"; "Continue"; final button "Send {n} Books" / "Send 1 Book" (disabled while busy or nothing chosen). Payload `{action:'send-share', recipientId, bookIds, message:trimmed, idempotencyKey}`.
- Limits: <=20 books per share, message <=400 chars, 10 share-sends per day (429 "Please try again later."), accepted friends only, own books only. The book is sent as a metadata snapshot; the cover is resolved lazily from the sender's book via `/api/social/image?kind=share`.
- On success: panel closes (if still the same panel), `lastActivity[friend]` set to now locally, toast "Sent {n} books to {name} 📚" / "Sent {n} book to {name} 📚" (emoji is part of the string). Failures show the server `error` text as the notice (fallback "Could not load the reading room.").
- The recipient only learns via the Inbox badge on their next load (no notification channel).

### 5.5 Recommendation acceptance -> created book (`social_private.accept_share`)
INSERT into `public.books(user_id, title, author, isbn, publisher, language, publication_year, media_type, series, issue_number, status, is_read, recommendation_source)` with: `user_id=me`; `title=snapshot.title`; `author=coalesce(snapshot.author,'Unknown author')` (an empty string stays empty); `isbn, publisher, language, publication_year, media_type, series, issue_number = nullif(value,'')`; `status='suggested'` (enum value `book_status` added in `20261001062708_recommendation_acceptance.sql`); `is_read=false`; `recommendation_source='friend'` (check: null or 'friend'). Other columns = defaults; `social_canonical_key` is a generated column; no tags/notes; cover filled afterwards (section 6).
- Friend provenance: only `recommendation_source='friend'` is stored on the book. Sender/share linkage lives in `social_private.accepted_items` (not client-readable; used to resolve covers). The sender name is NOT stored on the book; whether the UI shows who suggested it: unclear (only the "Suggested" badge found, bookshelf-app.js:5622).
- The response books are full `books` rows (`to_jsonb`); the client adds `tags:[]`, `categories:[]` (live.js:59).
- "Suggested" semantics: `status='suggested'` is its own book status (not `owned`, `borrowed`, `lent`). Suggested != Owned: the Owned tab filter excludes it (bookshelf-app.js:3417). Badge "Suggested" on cards (bookshelf-app.js:5622); editor StatusChoice value `suggested` labelled "Suggested" (5297). Quick menu for a suggested book has "Mark as Owned" (bookshelf-app.js:5597 -> `updateBookStatus(book,'owned')`, direct `books.update({status:'owned', lent_to:null})` by id, reading status unchanged; bookshelf-app.js:2854-2865). Owned shows no chip; Borrowed/Lent/Suggested do (product decision). Book stays `is_read=false` until the user marks it read.

## 6. Durable covers (`lib/social/durable-covers.js`, called at backend.js:52 after a successful accept-share)
- For `accepted = added + recovered` books that are mine and have neither `cover_path` nor `cover_url` (max 20, 3 concurrent workers):
  1. Service client RPC `social_asset(reader_id=me, kind:'accepted', target_id=<my new book id>)` returns `{ownerId,bucket:'book-covers',path|null,externalUrl|null,revision}` for the sender's source book cover (or null if none).
  2. If `path`: download from `book-covers` with the service role (bucket and path validated: path starts with the owner id, no `..`, `%`, `?`, `#`, backslash, control chars, <=1024). Else if `externalUrl`: `fetchTrustedCover`; if the provider is unreachable, just set `cover_url=externalUrl`.
  3. Must be image/jpeg|png|webp, non-empty, <=5 MiB; optimized by `optimizeCover`.
  4. Upload with the RECIPIENT's own RLS client to `book-covers` at `<myId>/books/<bookId>/cover-<first 20 hex of sha256(revision||bookId)>.<jpg|png|webp>` (cacheControl 31536000, upsert), then update `books` set `cover_path` (+`cover_url` = external URL when the source had one) where `id` and `user_id=me`, returning `id,cover_path,cover_url,updated_at`; these fields are merged into the response books. If the update fails the uploaded object is removed.
  5. All failures are silent ("best effort"). Books still without a cover get `social_cover_url` (`/api/social/image?kind=accepted&target=<bookId>`) + `social_cover_version` from `hydrateSocialImages` (backend.js:52).
- Purpose: the cover survives the sender editing/deleting the source book. A native client keeps this working by using `/api/social`; the direct-RPC route cannot (needs service role).

## 7. Business rules / who sees what
- Friendship = request/accept; one row per unordered pair; the target must have a non-empty username. Request limit 20/day, share limit 10/day. No block/mute/report found.
- Search exposes only `{user_id, username, profile_avatar_id}` plus caller-scoped friendship context; no email. Identities hydrate only for people related to me (friends, pending requests, share counterparts).
- Avatars visible by id to any signed-in user. Friend library + covers: accepted friendship + library visible to me. Share covers: only for shares addressed to me (pending/accepted).
- Library visibility is per friend (`library_shares`), default ON for friendships created through the API since 2026-11-04; legacy friendships follow `social_preferences.library_visible` (default off). Private-library-first: nothing public by default.
- Pending recommendations from someone later unfriended stay in the Inbox (no cleanup found): unclear.
- `ignore` of an incoming request deletes the row; the requester may re-request (counting toward their 20/day).

## 8. English strings
Server `error` strings (shown verbatim as notices): "Sign in required.", "Request denied.", "Social backend is not enabled.", "Social backend is awaiting setup.", "Action unavailable.", "Invalid recipient.", "Please try again later.", "Request too large", "Invalid request", "Missing request", "Invalid action", "Invalid target", "Invalid share", "Invalid selection", "Invalid visibility", "Invalid page", "Invalid library page", "Enter at least three username characters.", "Method not allowed." Client fallback "Could not load the reading room."; library 403 => "This reader keeps their shelf private."
Notices: "Friends updated.", "Friend library visibility updated.", "Recommendation ignored.", "Recommendation already accepted.", "Already on your shelf.", "Added {n} books to your shelf · UNREAD + SUGGESTED." (singular "book"), "Sent {n} books to {name} 📚" (singular "book"). Auto-clear after 4500 ms when no panel is open (live-social.js:10).
Other labels: Friends, Inbox, Share, Unfriend, "Share a little inspiration" (share panel title), "Opening the reading room…", "Close social panel", Back, Cancel, Continue, Previous, "Check and send", "Reader" (fallback name). Full tables: `lib/social/messages.js:2-144` (en), tr from :145, de from :287; extra keys in `lib/i18n.js:449-464,718` (socialSortFriends "Order friends", socialSortRecent "Recent", socialSortName "A–Z", socialNotifications "{count} notifications", socialNotificationsOne "{count} notification", socialReviewSend "Check and send", continue "Continue", previous "Previous"). Turkish and German exist for all.

## 9. Not present / unclear
- Comments/messages thread on a share: NOT IMPLEMENTED (only `book_shares.message`, <=400 chars, set at send). Searched lib/social and components for comment/thread: none for shares (book community comments are in `components/book-community.js`, not examined here).
- Realtime, push, polling: none.
- Whether Production has `LIQUID_BOOKSHELF_SOCIAL_ENABLED`: unverified (project notes say yes since v3.0.0).
- Native auth approach (cookie vs direct Supabase RPC): decision needed (section 0).
- `renderAvatar`/`renderCover` internals (use of versions), `profilePath` format (`/u/<username>` inferred), preset avatar ids: unclear.
- Whether the sender is displayed on an accepted Suggested book: unclear.
