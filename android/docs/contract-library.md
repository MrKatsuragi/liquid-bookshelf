# Contract: personal library and single book (for the native Android port)

Source of truth = the web code. Paths are relative to the repo root. `B` = `components/bookshelf-app.js`.
All Supabase calls below run as role `authenticated` (signed-in session, RLS by `auth.uid()`); there is no anonymous access to any of these tables.
English strings come from `lib/i18n.js` `dictionaries.en[key]` (key given in brackets). TR/DE exist under the same keys.

---------------------------------------------------------------------------------------------------
## 0. READ THIS FIRST: server routes only accept the web cookie session

Every `/api/*` route in this area authenticates with **cookies**, not an `Authorization` header:
- `/api/book-search`, `/api/book-cover`, `/api/book-cover/import`, `/api/book-rating`: `proxy.js` -> `lib/supabase/proxy.js:36` runs `supabase.auth.getClaims()` on the `@supabase/ssr` cookies; when `process.env.VERCEL` is set and there are no claims and the path is in `lib/supabase/signed-in-api.js:4` (`/api/book-search`, `/api/book-cover`, `/api/book-rating`, incl. sub-paths) it answers `401 {"error":"Please sign in again."}`, `Cache-Control: no-store`.
- `/api/book-cover/import`: `createServerClient(..., {cookies})` + `auth.getUser()` (`app/api/book-cover/import/route.js:42-59`), 401 `{"error":"Your session has expired."}`.
- `/api/community`: `lib/server/feedback-session.js:11-33` (cookie `createServerClient` + `auth.getUser()`); 401 `{"error":"Sign in to view community."}` / `"Sign in to post."` / `"Sign in to delete."`.
The server code never reads `Authorization: Bearer`. A native client must either (a) send the Supabase `@supabase/ssr` auth cookie (`sb-<project-ref>-auth-token[.N]`, chunked; value = `base64-` + base64url(JSON session)) on every call, or (b) the backend must be changed to accept a bearer token. **Unclear which the owner wants; not decided in code.** Cookie handling reference: `lib/supabase/cookies.js`, `lib/supabase/proxy.js`.
- POST/DELETE `/api/community` additionally require header `Origin` == `<scheme>://<Host header>` (`lib/community/request.js:sameCommunityOrigin`), else `403 {"error":"Request denied."}`. A native client must set `Origin: https://www.liquidbookshelf.com` and `Host` accordingly.
- Per-IP in-memory rate limits (`lib/server/rate-limit.js`): book-search 90/min, book-cover 90/min, book-cover/import 30/min, book-rating 60/min. Over limit: `429 {"error":"Too many requests. Please wait a moment."}` + `Retry-After` seconds.
- Everything that is plain Supabase (books/tags/book_tags/book_notes/storage) works with a normal supabase-kt session; no cookies needed.

---------------------------------------------------------------------------------------------------
## 1. Database schema for books (all columns, constraints, triggers)

Baseline: `supabase.schema.sql:1-32` (+ migrations listed). Table `public.books`:

| column | type | null/default | origin |
|---|---|---|---|
| id | uuid PK | `gen_random_uuid()` | baseline |
| user_id | uuid FK auth.users, cascade | NOT NULL | baseline |
| title | text | NOT NULL | baseline |
| author | text | NOT NULL default `'Unknown author'` | baseline |
| cover_url | text | null | baseline (external https URL) |
| cover_path | text | null | `20260809172000_add_book_covers_and_onboarding.sql` (path in private bucket `book-covers`) |
| language | text | null | `20260809145500_...metadata...sql` |
| publisher | text | null | same |
| publication_year | text | null | same |
| isbn | text | null | same |
| barcode | text | null | `20260815143000_add_book_identifiers_and_media_types.sql` |
| media_type | text | null | same |
| series | text | null | same |
| issue_number | text | null | same |
| status | enum `public.book_status` | NOT NULL default `'owned'` | baseline `('owned','lent','borrowed')` + `'suggested'` added by `20261001062708_recommendation_acceptance.sql:3` |
| is_read | boolean | NOT NULL default false | baseline |
| lent_to | text | null | baseline |
| created_at | timestamptz | default now() | baseline |
| updated_at | timestamptz | default now(); trigger `books_set_updated_at` (BEFORE UPDATE -> `set_updated_at()`, `supabase.schema.sql:213-228`) | baseline |
| recommendation_source | text | null, CHECK null or `'friend'` | `20261001062708:44` (set by the server RPC that accepts a friend's recommendation) |
| social_canonical_key | text | **GENERATED ALWAYS STORED** from `social_private.book_key(isbn,title,author,publisher,language,publication_year,media_type,series,issue_number)` | `20261001062708:45`; index `books_user_social_key(user_id, social_canonical_key)` |

CHECK constraints (`supabase.schema.sql:23-31`):
- `books_cover_path_not_data_check`: cover_path null or NOT matching `^(data:image/|blob:)` (case-insens.)
- `books_language_known_check`: language null or in `('tr','en','de','other')`
- `books_publication_year_format_check`: publication_year null or `^\d{4}$`
- `books_media_type_check`: media_type null or in `('book','comic','graphic_novel','manga')`
- `books_barcode_length_check` <= 64 chars; `books_series_length_check` <= 500; `books_issue_number_length_check` <= 64
- `lent_books_need_name`: `status <> 'lent' OR nullif(btrim(lent_to),'') IS NOT NULL`
- `non_lent_books_have_no_lent_to`: `status = 'lent' OR lent_to IS NULL`
Triggers: `books_set_updated_at` (above); `books_social_owner_lock` BEFORE INSERT/UPDATE/DELETE takes a per-user advisory lock (`20261001062708:57`; no data effect).
RLS (`supabase.schema.sql:118-133`): select/insert/update/delete only where `auth.uid() = user_id`. Never send `social_canonical_key` (generated; insert would fail). `id/created_at/updated_at` are server-assigned.

Other tables (`supabase.schema.sql:34-66`, RLS = owner only, tags/categories `user_id = auth.uid()`; join tables check the book and the tag/category belong to the caller):
- `tags(id uuid pk, user_id, name text not null, created_at)`; unique index `(user_id, lower(name))`.
- `categories(id, user_id, name, sort_order int default 0, created_at)`; unique `(user_id, lower(name))`. **No UI creates or edits categories**; they are only loaded and searched (text search + export join).
- `book_tags(book_id fk books cascade, tag_id fk tags cascade)` PK(book_id, tag_id).
- `book_categories(book_id, category_id)` PK(book_id, category_id).
- `book_notes(book_id uuid PK fk books cascade, user_id, body text NOT NULL CHECK char_length 1..2000, updated_at)`, `20261104140000_book_notes.sql`; RLS owner only (insert/update also require the book to be the caller's). Deleting a book cascades its tags links and note.
- Storage bucket `book-covers` (private, 5 242 880 bytes max per object, mime `image/jpeg|png|webp`), policies require `(storage.foldername(name))[1] = auth.uid()::text` for select/insert/update/delete (`20260809172000`).

---------------------------------------------------------------------------------------------------
## 2. Loading the library (B:1236-1293 `refreshLibrary`)

Needs a validated signed-in session. Sequence (every request goes through `protectedRequest` = auth-retry wrapper; failing auth shows `sessionExpired`):
1. Read local cache (IndexedDB, `lib/cache/private-library.js`) and show it immediately if valid (B:1246). Android: use Room/SQLite equivalent; optional.
2. In parallel:
   a. **Manifest**, paged 500: `from('books').select('id,updated_at,cover_path,cover_url,book_tags(tag_id),book_categories(category_id)').eq('user_id',uid).order('id').range(offset, offset+499)`, loop `offset += 500` until a page has < 500 rows; dedupe by id (B:1250-1260). (PostgREST embedded resources.)
   b. **Tags dictionary**: `from('tags').select('*').eq('user_id',uid).order('name').order('id').range(offset,offset+499)` paged 500 (B:1261-1273).
   c. **Categories dictionary**: same but `.order('sort_order')` first, then `.order('name').order('id')`, paged 500.
3. **Delta**: `changedBookIds(cached, manifest)` (`private-library.js:13-20`) = manifest ids not in cache, OR `updated_at` missing/different, OR `cover_path` differs, OR `cover_url` differs (null treated as ''). Fetch those full rows in batches of 100 ids, 3 batches concurrently (`lib/cache/library-sync.js`): `from('books').select('*').eq('user_id',uid).in('id',batch)` (B:1280).
4. **Merge** (`mergeLibraryManifest`, `private-library.js:21-29`): final list = manifest order filtered to rows that exist; each book = full row + `tags: [ {id,user_id,name,created_at} ]` (via manifest `book_tags[].tag_id` -> tags dictionary, unknown ids dropped) + `categories: [ {id,user_id,name,sort_order,created_at} ]`; then **sorted by created_at DESC**. Books deleted server-side vanish because the manifest is authoritative.
5. On failure: if a cache was shown and error is not an auth error -> warning `cachedLibraryShown` "Showing cached library. Sync will retry when you sign in again."; else full-page error `libraryLoadFailed` "Couldn't load your books. Refresh to try again." (auth error -> `sessionExpired` "Your session expired. Please sign in again."). While loading: empty-state text `loadingLibrary` "Loading your library...".
6. Triggered on sign-in / session user change (B:979-989). No polling, no realtime, no refocus reload (project rule). Local edits update state optimistically (see section 7).

Cache shape (what is persisted; not required for Android): fields `id,user_id,title,author,cover_url,cover_path,cover_version,cover_updated_at,language,publisher,publication_year,isbn,barcode,media_type,series,issue_number,status,is_read,lent_to,recommendation_source,social_cover_url,social_cover_version,created_at,updated_at,tags,categories` (`private-library.js:5`); a `cover_url` that is a signed Supabase URL is stripped. Cache version 1.

### UI book object (all fields)
DB columns (section 1) + `tags[]`, `categories[]` as above, plus client-only/derived:
- `cover_display_url` (signed URL string, only set after save, B:2791),
- `cover_version`, `cover_updated_at`, `social_cover_url`, `social_cover_version` (NOT DB columns of `books`; only present on social-hydrated rows, `lib/social/assets.js:21-28`; `coverVersion()` falls back to `'path-v1'`),
- `preview_suggested`, `external`, `description` (in-memory friend suggestions / Hot-topic books; not persisted; read-only detail, "Add to library").
Draft/edit form object: `emptyDraft` B:139-163 (`title, author, cover_url, cover_path, cover_display_url, coverFile, coverPreviewUrl, removeCover, language, publisher, publication_year, isbn, barcode, media_type 'book', series, issue_number, status 'owned', is_read false, lent_to, tags [names], tagInput, metadataTags []`).

---------------------------------------------------------------------------------------------------
## 3. Library screen

### 3.1 State and stored values
- Ownership filter `activeTab` (B:279): `'all'` ("My Library", default) | `'owned'` ("Owned" [filterOwned]) | `'lent'` ("Lent") | `'borrowed'` ("Borrowed"). Defined `B:122-129`. There is **no Suggested tab**.
  - `all`: every book (incl. `status='suggested'`).
  - `lent`: `status==='lent'`; `borrowed`: `status==='borrowed'`.
  - `owned`: `status !== 'borrowed' && status !== 'suggested' && !preview_suggested` (so a lent book still counts as Owned) (B:3413-3417).
  - Tapping an active ownership chip toggles back to `all` (B:3363).
- Read filter `readFilter` `'all'|'read'|'unread'` (default all); label group "Reading" [filterGroupReading] with chips "Read"/"Unread"; the sort menu variant has "All" [readingAll]. Tapping the active one resets to all. Match: `(readFilter==='read') === Boolean(book.is_read)`.
- Type filter `typeFilter` (B:281, bookTypes B:134): `'all'` | `'book'` (label "Book") matches `media_type` in `['book','',null,undefined]`; `'comics'` ("Comics") matches `['comic','graphic_novel']`; `'manga'` ("Manga") matches `['manga']`. Group heading "Type" [filterGroupType]; on phones the group is only shown when the library contains a comic/graphic_novel/manga book or the filter is active (B:3218, 3370); desktop side bar lists all three. Tapping the active one resets to all.
- Sort `sortBy` (B:164-170), default `'recent'`: `recent` "Recently Added" (created_at DESC), `title-asc` "Title A–Z", `title-desc` "Title Z–A", `author-asc` "Author A–Z", `author-desc` "Author Z–A". Implementation B:3422-3428: `a.title.localeCompare(b.title)` (browser default locale; plain `localeCompare`, no folding), same for author; recent = `new Date(b.created_at) - new Date(a.created_at)`. Equal keys keep prior order (JS stable sort over the created_at-desc list).
- View mode `viewMode` (B:171-175, default `'medium'`): `list` "List" (title + " - author" line + badges, no cover), `medium` "Grid" (cover, title, author, badges), `cover` "Covers" (cover large, marquee-scrolling title, author, badges). Menu label "Library View" [libraryViewMode]. Persisted per user in `localStorage['liquid-bookshelf:<userId>'] = {viewMode, themePreference}` (B:824-870). No other view modes (no "spines"/vinyl; spines exist only inside feed highlights, out of scope).
- `filtersActive = readFilter!=='all' || activeTab!=='all' || typeFilter!=='all'`; reset clears those three (B:3373-3374).
- Phones (<=800px) get a bottom "Filter" sheet (`FilterSheet`, B:6948) with groups Sort, Reading, Ownership, [Type], View; page updates live, button "Show books" closes it. Desktop shows the same groups as chips.

### 3.2 In-library search (B:3396-3412, `lib/search-fold.js`)
- Search box placeholder "Search books" [searchBooks]. The list is filtered only by `searchText`, which is set on Enter / magnifier press (`onSubmit` trims) or cleared when the box becomes blank or the clear button is hit (B:3381-3386). Typing alone only shows suggestions.
- Suggestions (live): first 6 books (in `displayBooks` order) whose folded `title + ' ' + author` contains the folded typed text (B:3349-3358); tapping one opens Book Detail.
- Fold function `foldSearchText` (`lib/search-fold.js`): `String(v ?? '').toLocaleLowerCase('tr')` -> NFD -> strip U+0300-036F -> map `ı->i, ß->ss, æ->ae, œ->oe, ø->o, đ->d, ł->l, þ->th` -> replace every run of non-(letter|digit) (Unicode `\p{L}\p{N}`) with a single space -> trim. Needle = fold(searchText); haystack = fold(join(' ', title, author, language (the CODE e.g. 'tr'), publisher, publication_year, isbn, 'read' or 'unread', each tag name with leading `meta:` removed, each category name)); match = `haystack.includes(needle)` (substring of the whole phrase; no tokenizing, so "tr" matches Turkish books). (The Turkish lowercase is why `I` -> `ı` -> `i`.)
- Matching also covers hidden `meta:` tags (see section 4.6).

### 3.3 Cards, paging, counts, empty states
- Page size 120 (`bookPageSize()` B:5876); below the grid button "Show more ({count} left)" [showMoreBooks] adds 120; limit resets to 120 when tab/read/search/sort/type change (B:3284). Android may use a normal lazy list instead.
- Counts shown: "Show more (N left)" and "{n} selected" in the bulk bar; there are **no per-tab/total counters**. (The feed "Today / Read Again / Hot Topics" cards are another module.)
- Badges (`Badges`, B:5609-5642): read badge always: "READ" / "UNREAD" (uppercased `read`/`unread`); unless read-only: media badge `mediaComic` "COMIC" / `mediaGraphicNovel` "GRAPHIC NOVEL" / `mediaManga` "MANGA" (none for book/null); "SUGGESTED" when `status==='suggested'` (or preview); "BORROWED" when borrowed; lent: list/grid "LENT TO <name>" [lentTo + lent_to], detail view "LENT"; up to 3 non-`meta:` tags in grid/cover (none in compact/list), then "+N". Tapping the badge does nothing (read toggle is in menu and detail).
- Empty states: library has 0 books (after loaded, no error): icon + "Your shelf is empty" / "Add your first book to start your library." + button "Add Book" [emptyLibraryTitle/Body/addBook]. Books exist but the filter yields none: "No books found." [noBooksMatch].
- Card tap -> Book Detail (section 6); press-and-hold (480 ms, move > 10 px cancels) or right-click -> quick menu (7.2). In selection mode a tap toggles selection.

---------------------------------------------------------------------------------------------------
## 4. Add / Edit book

Screens: modal `add` ("Add Book" [addBook]) and `edit` ("Edit Book" [editBook]); Edit is opened from Book Detail ("Edit" button) or the quick menu; its back chevron returns to the detail view. Component `BookModal` B:4910-5351 (editor B:5156-5350).

### 4.1 Fields (labels, allowed values)
| field | label | rules |
|---|---|---|
| title | "Title" (marked "Required"), placeholder "Start typing a title…" | required, trimmed; autosuggest from `/api/book-search` (section 5.2) |
| author | "Author" ("Required"), "Start typing an author…" | required (non-blank); user must type e.g. "Unknown"; autosuggest |
| publisher | "Publisher", "e.g. Penguin Books" | optional free text |
| isbn | "ISBN", "e.g. 9780141439518", numeric keyboard; camera button "Scan Barcode" | optional free text, **no client validation** |
| language | "Language" dropdown | `''` ("Unknown" [languageUnknown]) \| `tr` "Turkish" \| `en` "English" \| `de` "German" \| `other` "Other" (B:182-188); stored via `normalizeBookLanguage` (accepts tr/tur/turkish/turkce/türkçe, en/eng/english, de/deu/ger/german/deutsch, other; anything else -> null) |
| media_type | "Media type" dropdown | `book` "Book" \| `comic` "Comic" \| `graphic_novel` "Graphic novel" \| `manga` "Manga"; default `book`; `normalizeBookMediaType` lowercases and maps `-`/space to `_`, invalid -> '' -> stored null |
| publication_year | "Year", "e.g. 2024", numeric keyboard | optional; **not validated client-side** but DB requires `^\d{4}$` (see 4.4 quirk) |
| series, issue_number | "Series" ("e.g. One Piece"), "Issue number" ("e.g. 12") | only shown when media_type is comic/graphic_novel/manga; DB limits 500 / 64 chars |
| barcode | (no input; filled by scanner/search) | DB limit 64 |
| cover | buttons "Find Cover" (busy text "Finding a cover"), "Upload Cover", and in edit when a cover is visible "Remove Cover"; "Other Covers" picker | section 5 |
| status | section "Your copy" [statusSectionTitle], legend "Where is it?" | segmented choice: "Owned" (`owned`), "Borrowed" (`borrowed`), "Lent" (`lent`), "Suggested" (`suggested`); default `owned`. Hint text per value: owned "It’s on your shelf." borrowed "You borrowed it from someone." lent "Someone has your copy. Add their name so you remember." suggested "A friend recommended it; you don’t own it yet." |
| lent_to | input with placeholder "Who did you lend this book to?" | shown only when status = lent; switching to another status clears it |
| is_read | legend "Have you read it?"; buttons "Unread" / "Read" | boolean, default false |
| tags | "Tags" chip editor, placeholder "Novel, Fantasy" (empty) / "Add Tag" | see 4.6 |
Buttons: "Cancel", "Save Book" (add) / "Save Changes" (edit); busy text "Saving...". Double-submit is blocked.

### 4.2 Validation and exact messages
- Form submit with empty title/author: no request; inline red messages `titleRequiredError` "Add the book’s title." and `authorRequiredError` "Add the author (or “Unknown”)." (B:4948-4949, 5173-5177).
- `saveBook` (B:2616+) then re-checks and shows a warning notice: no session -> "Sign in first."; blank title -> "Enter a book title first."; blank author -> "Enter the author first."; status lent with blank lent_to -> "Enter the name of the person you lent this book to." (return false, nothing saved).
- Lending dialog (single/bulk lend): title "Who did you lend this book to?" / "Who did you lend these books to?", field "Name" with placeholder "Person's name", buttons "Lend" (disabled while blank) and "Cancel" (B:5825-5873).
- Server errors go through `friendlyErrorKey` (`lib/ui/friendly-error.js`) -> notice text: offline/`failed to fetch` -> "You're offline. Try again."; HTTP 429 / "rate limit"/"too many" -> "Too many tries. Wait a moment."; 401 / jwt/session/refresh token -> "Please sign in again."; 403 / row-level security / permission denied / 42501 -> "You can't do that."; storage/quota/413 -> "That file is too big."; everything else (incl. CHECK violations) -> "Something went wrong. Try again." [errorGeneric]. Raw backend messages are never shown. Notice kinds: success / warning / error / info.
- Success notices: "Book added." / "Book updated.". Edit success returns to the detail view; add success closes the modal and prepends the book to the in-memory list.

### 4.3 Exact insert/update payload (`B:2670-2719`)
```
payload = {
  user_id:          session.user.id,
  title:            draft.title.trim(),
  author:           draft.author.trim() || 'Unknown author',   // author is required by the UI so effectively the typed value
  cover_url:        draft.removeCover ? null : (draft.cover_url.trim() || null),
  cover_path:       nextCoverPath || null,
  language:         normalizeBookLanguage(draft.language) || null,
  publisher:        draft.publisher.trim() || null,
  publication_year: draft.publication_year.trim() || null,
  isbn:             draft.isbn.trim() || null,
  status:           draft.status,                              // 'owned'|'borrowed'|'lent'|'suggested'
  is_read:          Boolean(draft.is_read),
  lent_to:          draft.status === 'lent' ? draft.lent_to.trim() : null,
  // only when the identifier columns exist (they do on the hosted DB; probe below):
  barcode:          draft.barcode.trim() || null,
  media_type:       normalizeBookMediaType(draft.media_type) || null,
  series:           draft.series.trim() || null,
  issue_number:     draft.issue_number.trim() || null,
}
add:    supabase.from('books').insert(payload).select().single()
edit:   supabase.from('books').update(payload).eq('id', draft.id).select().single()
```
- `nextCoverPath` = `''` if `removeCover` or the external cover URL changed on an existing book; else the previous `cover_path`; a freshly uploaded file overrides it with the new storage path (section 5.1).
- Schema probe (`bookIdentifierColumnsAvailable`, B:2606-2625, cached per session): `from('books').select('barcode, media_type, series, issue_number').limit(1)`; if the error text mentions those columns, the identifier fields are omitted from the payload and the warning "Book saved, but comic identifiers require the pending database migration." is shown. The hosted DB already has the columns (migration applied), so Android can always send them.
- `fallbackPayload` logic (B:2721-2758): if the first insert/update errors and the error text (`message + details + hint`, lowercased) contains any of `language|publisher|publication_year|isbn` (missing-metadata test) or `barcode|media_type|series|issue_number` (missing-identifier test) or `cover_path`, the call is retried ONCE (same insert/update, `select().single()`) with those keys deleted from the payload: metadata set -> `language, publisher, publication_year, isbn` removed (warning "Book saved. Some details could not be synced." [bookMetadataNeedsMigration]); identifier set -> `barcode, media_type, series, issue_number` removed (warning bookIdentifierNeedsMigration); `cover_path` missing -> key removed (and if a file was uploaded in the same save: delete the upload and fail with "Cover uploads are temporarily unavailable.").
- **QUIRK (replicate or fix deliberately):** the error test is a plain substring match on the error text, and Postgres CHECK-violation messages contain the constraint name (`books_publication_year_format_check`, `books_media_type_check`, `books_barcode_length_check`, ...). So an invalid year (e.g. "24" or "2024a") makes the first attempt fail, then the retry silently drops language, publisher, publication_year and isbn and saves the book with the warning "Book saved. Some details could not be synced." Android should validate year `^\d{4}$` (or empty), barcode <= 64, series <= 500, issue <= 64 locally and not rely on this path. A `lent_books_need_name` violation does NOT match, so it surfaces as the generic error.
- On a final error: if a cover was uploaded in this attempt it is deleted from storage (`remove([path])`), notice = friendlyError text, nothing else changes.
- After a successful row write, in this order: (1) external-cover import if needed (5.3) ; (2) tags (4.6) ; (3) remove the previous private cover object when its path changed (5.4) ; (4) signed URL for `book.cover_path` stored as `cover_display_url`; (5) close modal; local state updated (`tags: nextTags`, `categories` kept from the previous object, or `[]` for new).
- Tag-sync failure after the book row was written: error notice, modal stays open, return false (the book row is already saved; the cover import is not rolled back).

### 4.4 Discard dialog (B:2469-2488, ConfirmDialog)
Shown when closing add/edit (X, Escape, backdrop, hardware-back equivalent) while the draft differs from its baseline (`serializeBookDraft`: all fields incl. `tagInput`, `hasCoverFile`, `removeCover`, sorted tags/metadataTags). Title "Discard unsaved changes?" [discardChanges], message "Your unsaved changes will be lost.", buttons "Discard" (danger, muted destructive) and "Cancel"; **no Save button**. Discard in add -> close; in edit -> back to Book Detail (or close if the book is gone). The editor's own "Cancel" button in edit mode reverts to the baseline and returns to Book Detail **without** a confirm (B:4225); in add mode it behaves like X. Back chevron (edit opened from detail) confirms only when dirty.

### 4.5 Status/read semantics
- `lent_to` only for `lent`; `updateBookStatus` (single) with `lent` opens the Lend dialog; other statuses: `update({status, lent_to:null}).eq('id',id).select('id,updated_at')` (B:2854-2875), notice "Book status updated." (lent: "Book marked as lent.").
- Lend (single or bulk, B:2965-2994): `update({status:'lent', lent_to:name}).in('id', ids).select('id,updated_at')`; "Book marked as lent." / "Selected books marked as lent."; bulk skips borrowed books: if none are lendable "A borrowed book cannot be lent."; skipped count -> "Books marked lent. {count} borrowed skipped."
- "Suggested" != "Owned": an accepted friend recommendation arrives as `status='suggested', is_read=false, recommendation_source='friend'` (created by a server RPC, not by this client) and "Mark as Owned" ("Mark as Owned" [socialMarkOwned]) only does the update above with status `owned`; `recommendation_source` stays `'friend'`.

### 4.6 Tags (`syncBookTags` B:2811-2852, `normalizeTagList` B:6931, `TagEditor` B:5690)
- Editing UI: chips; Enter or blur or typing a comma commits the typed text (comma splits several); Backspace on empty input removes the last chip; duplicates removed case/accent-insensitively via `foldSearchText`; chip remove button title "Remove {tag}".
- Draft `tags` (visible) = tag names not starting with `meta:` (case-insens.); `metadataTags` = names starting with `meta:` with the prefix removed (they are hidden from chips and badges but searchable; they come from the online search result's `metadataTags`, see 5.2).
- Save: names = unique([...normalizeTagList(draft.tags), ...draft.metadataTags.map(t => 'meta:' + t)]) (set-unique by exact string).
  1. `from('book_tags').delete().eq('book_id', bookId)` (always, even for new books).
  2. If names empty -> done, result `[]`.
  3. For each name: look in the already-loaded `tags` dictionary for a tag with `foldSearchText(tag.name) === foldSearchText(name)`; if found reuse it; else `from('tags').insert({ user_id, name }).select().single()`.
  4. `from('book_tags').insert([{book_id, tag_id}, ...])`.
  Not atomic. New tags are merged into the in-memory dictionary sorted by `name.localeCompare`. Orphan tags are never deleted. Note: DB uniqueness is on `lower(name)` while the app matches with the accent-folding function, so two names that only differ by accents are treated as the same by the app and reuse the first.

---------------------------------------------------------------------------------------------------
## 5. Covers

### 5.1 Columns and decision
- `cover_url`: external URL (https, usually Open Library / Google Books). `cover_path`: object path inside private bucket **`book-covers`**. Both can be set on one book (external kept + a private backup). **Display priority: `cover_path` first**, then `cover_url` (B:6831-6881, `bookImageIdentity` `private-library.js:38-45`):
  1. local preview/`removeCover` -> use local preview or nothing;
  2. `cover_path` -> bucket `book-covers`, signed URL (below);
  3. else `cover_url` (or `social_cover_url`; or for `recommendation_source==='friend'` with no cover fields the URL `/api/social/image?kind=accepted&target=<bookId>` which is cookie-authenticated and served same-origin, `lib/social/assets.js`); an http(s) or root-relative URL that is not a signed URL is used directly, otherwise nothing.
- No image / image failed to load: grid/list shows a book-icon placeholder; the large ("full": Detail, editor) cover shows a **cloth cover**: solid colour `clothColor(title)` with the title (bold) and author (small) drawn on it. `clothColor` (`lib/ui/cloth-color.js`): `hash=0; for each Unicode code point c of title: hash = (hash*31 + c) >>> 0` (unsigned 32-bit); colour = `['#6b3434','#2f5550','#4a5a32','#4d3d63','#6e5228','#2f4560','#5a3a4f','#3f5a5f'][hash % 8]`. While a private cover is still resolving the plain placeholder is kept (no cloth flash).
- Private image URL: `supabase.storage.from('book-covers').createSignedUrl(path, 3600)` (B:1304-1318), cached in memory by (userId,bucket,path), reused while > 60 s remain (`lib/ui/signed-url-cache.js`); failures return '' (placeholder). The web also caches downloaded bytes in IndexedDB keyed `[userId,bucket,path,version]` (150 MB / 1500 images cap, 12 MB per image max) and makes 320-px-wide JPEG(0.84) thumbnails for cards (`lib/ui/cover-thumbnail.js`); version = `cover_version || social_cover_version || cover_updated_at || 'path-v1'`. Android should cache by `(path, updated_at)` equivalent; thumbnails are a web memory workaround.

### 5.2 Upload (user picks a file) (B:2311-2334, 2656-2672)
Validation messages: not an image -> "Choose an image file."; type not jpeg/png/webp -> "Use a JPEG, PNG, or WebP image."; > 12 MB -> "Choose an image smaller than 12 MB."; decode failure "That image could not be opened."; canvas fail "The image could not be prepared." / "The image could not be compressed."
Processing: scale down to fit **900 x 1400** (aspect kept, never enlarge), encode **WebP quality 0.88**. Upload: `supabase.storage.from('book-covers').upload('<userId>/cover-<Date.now()>.webp', blob, { contentType:'image/webp', cacheControl:'3600', upsert:true })`. Upload failure -> notice `friendlyError` or "Cover didn't upload. Your old cover stays." and the save is aborted (return false). Choosing a file clears `cover_url`, `cover_path`, `cover_display_url`, `removeCover` in the draft (so the saved row has `cover_url=null`, `cover_path=<new path>`).
Server-side file rules: bucket limit 5 MB, mime jpeg/png/webp only.

### 5.3 External cover -> private backup: `POST /api/book-cover/import`
- When saving and `draft.cover_url` is non-empty, no file was picked, not removed, and (new book OR URL differs from the stored `cover_url`), after the row is written the client calls this (B:1320-1336, 2767-2775).
- Auth: cookie session (section 0). Request: `Content-Type: application/json`, body `{"bookId":"<uuid>","externalCoverUrl":"<url <= 2048 chars>"}`.
- Server steps (`app/api/book-cover/import/route.js`, `lib/server/cover-import.js`): validates uuid and length; `getUser()`; `books.select('id,user_id').eq('id',bookId).maybeSingle()` must belong to the user; downloads the image with SSRF guards (https only, no credentials/ports, hosts allowed: `covers.openlibrary.org`, `books.google.com`, `books.googleusercontent.com`; redirects (max 3) only to the same hosts plus `archive.org` / `iaNNN.us.archive.org`; DNS must resolve to public IPs; 7 s timeout; <= 5 MB; content-type must be jpeg/png/webp); re-encodes with sharp to fit 900x1400 WebP q88 when smaller or bigger than the source (else keeps the original bytes); uploads to `book-covers` at `<userId>/books/<bookId>/cover-<first 20 hex of sha256(finalSourceUrl)>.<ext>` with `cacheControl:'31536000', upsert:true`; then `books.update({cover_path}).eq('id',bookId).eq('user_id',uid).select('id, cover_path, cover_url').single()` (on failure removes the uploaded object).
- Responses: `200 {"coverPath":"<path>","coverUrl":"<cover_url or null>"}`; `400 {"error":"Invalid request."}` / `{"error":"Invalid cover import request."}`; `401 {"error":"Your session has expired."}`; `404 {"error":"The book could not be found."}`; `422 {"error": <one of "The selected cover URL is invalid." | "The selected cover source is not allowed." | "The cover source could not be reached." | "The cover source could not be downloaded." | "The cover source redirect is not allowed." | "The cover source is temporarily unavailable." | "The selected cover is not a supported image." | "The selected cover is too large." | "The cover source is not reachable." | "The cover could not be backed up.">}`; `502 {"error":"The cover could not be saved."}` / `{"error":"The book cover backup could not be completed."}`; `429` rate limit.
- Client treats `!ok || !coverPath` as failure: warning notice `coverBackupSkipped` "Book saved. The cover couldn't be backed up." (book keeps the external `cover_url`); on success the local book gets `cover_path = coverPath`. Android alternative: do the download + upload itself (only the host allow-list/size rules above are server policy).

### 5.4 Cleanup of orphaned private covers (B:2336-2354)
`removeBookCoverIfUnreferenced(path, currentBookId)`: `from('books').select('id').eq('cover_path', path).limit(2)`; if no returned row has an id different from `currentBookId`, `storage.from('book-covers').remove([path])`. Called: after a save when the previous `cover_path` differs from the new one (excluding the saved book); after single delete; after bulk delete (for each deleted book's path). Errors are logged only.

### 5.5 Find Cover (in the editor) and cover enrichment
- "Find Cover" button (B:5075-5108): query = `(draft.isbn || draft.title).trim()`; if it is not lookup-ready (text < 3 chars, numeric-unknown < 6 digits) -> message "Enter a title or ISBN first, then try Find Cover again." else it runs the normal `/api/book-search` fast search (5.7) with `q`/`isbn`, collecting `coverCandidates`. When done: no candidates -> "No cover found for this book. You can upload one instead."; first candidate is auto-applied when the book has no visible cover -> "Cover found. Other covers are below if you prefer one."; otherwise "Covers found. Pick one below." Picking a thumbnail in "Other Covers" sets `draft.cover_url = that URL` and clears `cover_path/cover_display_url/coverFile/removeCover`. Candidate dedupe key `coverCandidateKey` (`lib/book-search/candidates.js:402`): Open Library id `/b/(id|olid)/<id>` -> `openlibrary:<id>`; Google (`books.google.*`/`*googleusercontent.com`) -> `google:<id param or sourceIds.googleBooks>`; else URL minus `utm_source,utm_medium,utm_campaign,zoom,edge,source` and hash.
- Enrichment for results with no cover: `GET /api/book-cover?title=&author=&isbn13=&isbn10=` (top 5 results, 3 concurrent, each key tried once per session; `lib/book-search/cover-enrichment.js`). Cookie session required (listed in signed-in paths). Params: `title`,`author` (<=200 chars each), `isbn13`,`isbn10` (valid ISBN only). Response `200 {"cover":{"url":"https://...","source":"google-books-cover"}|null,"cached":bool}` or `{"cover":null,"status":"not-enough-data"}` (no ISBN and empty title). `Cache-Control: no-store`; server caches successes 7 days. It queries Google Books (ISBN first; else `intitle:"x" inauthor:"y"` with match score >= 0.72 with author / 0.58 without); Google 429/5xx -> `cover:null`. When a suggestion is selected without a cover the cover found here is applied only if the draft still has no cover (B:2534-2541).
- Library bulk "Find Covers" (selection bar, B:2894-3030): for selected books with no `cover_display_url` and no `cover_url`: `GET /api/book-search?title=<t>&author=<a>&coverOnly=1&language=all&locale=<app lang>` -> first result with `cover_url`; then `from('books').update({cover_url}).eq('id',id).select('id,updated_at')` (does NOT import it into storage). Sequential. Notices: "Finding covers {current}/{total}..." ; none to do -> "Selected books already have covers."; end "{found} covers found. {missing} not found." Single-book `findSingleCover` exists in code but is **not reachable from the quick menu** (menu has no Find Cover; project decision: it belongs in Edit).

---------------------------------------------------------------------------------------------------
## 6. Online search while adding

### 6.1 Request builder (`lib/book-search/request.js`, B:1338-1353)
`buildBookSearchRequest(text, {mode, language, locale, country, resultType})` -> query string:
`mode` = `fast`|`deep`; `language` = `all|tr|en|de` (invalid -> all); `locale` = `tr|en|de` (invalid -> en) = app UI language; `country` = uppercase ISO-3166 alpha-2 of the profile country (may be empty string); optional `resultType` = `books|comics`. Then exactly one of: `isbn=<normalized>` (when `detectIdentifier(text).lookup==='isbn'`), or `identifier=<digits>&identifierType=<type>` (lookup `comic` or `identifier`), or `q=<value>` (text).

### 6.2 Identifier detection (`lib/book-search/identifier.js`, `lib/book-search/isbn.js`)
`detectIdentifier(input, formatHint)` returns `{type, value, raw, lookup, format, baseValue?, supplemental?}`:
1. empty -> `{type:'text', value:'', lookup:'text'}`.
2. If `raw` contains anything outside `[0-9Xx whitespace + . -]` -> `type:'text'`, `value=raw`.
3. `isbn = raw uppercased with everything but 0-9X removed`: valid ISBN-10 (checksum, weights 10..1, `X`=10) -> `type:'isbn10', lookup:'isbn', value:isbn`; valid ISBN-13 (`978|979` + checksum 1/3 weights) -> `type:'isbn13', lookup:'isbn'`.
4. `digits = raw.replace(/\D/g,'')`: 17 or 18 digits whose first `len-5` digits are a valid GTIN -> `type:'comic_barcode', lookup:'comic', value:digits, baseValue, supplemental(last 5)`.
5. format hint normalized to `ean_13|ean_8|upc_a|upc_e` (accepts `ean13`, `upc-a`, ...): `upc_e` with 6 or 8 digits -> `type:'upc', lookup:'comic'`; 12 digits with valid GTIN-12 check -> `type:'upc', lookup:'comic'`; 8/13/14 digits with valid GTIN check -> `type:'ean', lookup:'identifier'`; all digits (separators only) -> `type:'unknown_numeric', lookup:'identifier'`; else `type:'text'`. GTIN check: weights 3,1 alternating from the right over all but the last digit; `(10 - sum%10)%10 == last`.
- "Lookup ready" (`isBookLookupReady`, B:6617): text needs >= 3 chars; `unknown_numeric` needs >= 6 digits; any other type is ready. `isExactIdentifier` = value present and type != text. Status key per type for hints: `isbn10Detected` "ISBN-10 detected", `isbn13Detected` "ISBN-13 detected", `upc|comic_barcode` -> "Comic barcode detected", `ean` -> "Barcode detected", `unknown_numeric` -> "Numeric identifier detected" (these strings exist in i18n; only the scanner/lookup status messages below are surfaced in the UI path read here).

### 6.3 `GET /api/book-search` (`app/api/book-search/route.js`)
Cookie session required (section 0). Query params (all optional):
`q` (<=200), `title` (<=200; **wins over q**), `author` (<=200), `field` (`title`|`author`; as-you-type autofill), `isbn` (<=40), `identifier` (<=80), `identifierType`, `resultType` (`books|comics|all`), `mode` (`fast` default | `deep`), `language` (`all|tr|en|de`), `country` (ISO-2 or ''), `locale` (`tr|en|de`, default en), `coverOnly=1`, `debug=1`.
Processing: `isbn` (or an identifier detected as ISBN) normalized to digits/X; invalid ISBN -> 400. Need an ISBN, an identifier, or >= 3 chars of `title||q`, else 200 with empty result. Discovery runs over providers (Open Library, DNB SRU, Google Books lowest priority, ISBNdb, WorldCat; each skipped if not configured), results ranked, cached (memory 20 min; Supabase `book_metadata_cache` 24 h, 30 days for ISBN). Language filter keeps candidates whose `language` equals the filter (`tr|en|de`); if the language-neutral pool has < 3 field matches the server also queries with the chosen language; for `field=title` it adds a broad fallback search (typo/title+author tolerant). Limits: fast 18 results, deep 40; `coverOnly` keeps only candidates with a cover, max 8. `field` results are re-ranked by `titleSuggestions` / `authorSuggestions` (`lib/book-search/field-adapters.js`: relevance 5 equal, 4 startsWith, 3 includes, 2 all tokens, 1 one-edit typo; distinct works first).
Responses:
- `200` `{ "results":[Candidate], "coverCandidates":[Candidate], "diagnostics":{ "mode","elapsedMs","languageCounts":{"turkish","english","german","all"},"dedupedEditions","providerFailures" }, "cached": false|"memory"|"supabase" }` (empty search: no `cached`). Headers `x-liquid-search-ms`, `Cache-Control: public, s-maxage=1200, stale-while-revalidate=300`. `debug=1` returns a larger diagnostics object (not needed).
- `400` `{"error":"Enter a valid ISBN-10 or ISBN-13.","code":"invalid_isbn","results":[],"diagnostics":{...}}`
- `503` `{"error":"Book search is temporarily unavailable. You can still enter the details manually.","code":"book_search_unavailable","results":[],"coverCandidates":[],"diagnostics":{...}}`
- `401` (not signed in), `429` (rate limit) as in section 0.
Client error text: `data.error` else `bookSearchFailed` "Book search failed."; the as-you-type search shows `searchUnavailableTypeIt` "Search isn't working. Type the details yourself." (legacy lookup) or `fieldSearchUnavailable` "Search is unavailable. You can still type manually."; "More editions" failure `searchDeepUnavailable` "More results aren't loading. The ones shown are fine."

### 6.4 Candidate JSON (`toClientCandidate`, `lib/book-search/candidates.js:322-379`)
Each element of `results[]` / `coverCandidates[]` (cover candidates are the same shape with one `coverCandidates` entry; <= 36, deduped by `coverCandidateKey`):
```
id, workKey, source (joined string), sources[], sourceIds{ googleBooks?, openLibraryEdition?, dnb? ... },
editionIdentity{ editionTitle, editionAuthor, editionLanguage, editionPublisher, editionYear, editionISBN, editionBarcode,
                 editionMediaType, editionCover, editionSeries, editionIssueNumber, editionSource, editionCountryCodes[] },
...(same keys repeated at top level),
title, author (authors joined by ', '), authors[], cover_url, language ('tr'|'en'|'de'|''), languageLabel ('Turkish'|'English'|'German'|''),
publisher, displayTitle, displayAuthor, displayPublisher, displayLanguage, displayCover,
coverCandidates:[{ url, source, size ('small'|'medium'|'large'|''), width|null, height|null, sourceIds }],
year, publishedDate, isbn (isbn13 else isbn10), isbn10, isbn13, barcode (digits only or ''),
mediaType, media_type ('book'|'comic'|'graphic_novel'|'manga'), popularitySignals, relevanceBucket, countryCodes[],
series, seriesPosition, issueNumber, issue_number, metadataTags[] (<=10 strings), score (number, 2 decimals)
```
Normalization rules (`normalizeCandidate`, lines 33-116): title required (HTML tags/entities stripped, whitespace collapsed); `language` via explicit field or inferred from title/publisher/ISBN prefix (only tr/en/de); `year` = first 4-digit 1500-2100 found; cover URLs forced to https; `mediaType` explicit else inferred by `lib/book-search/media-type.js` (manga words/publishers -> `manga`; "graphic novel" -> `graphic_novel`; comic words/publishers -> `comic` if an issue/volume number exists else `graphic_novel`; default `book`); for non-book types `series` and `issueNumber` are filled from the title via `volumeFromTitle` (patterns like "Naruto 1. Cilt", "One Piece, Vol. 3", "Saga #7"; never a bare trailing number). `metadataTags` = unique non-empty of `[publicationYear, languageLabel, ...categories, publisher, isbn, series, issueNumber]` capped at 10.

### 6.5 How a chosen result fills the form (`useSuggestion` B:2508-2541, `selectedBookMetadata` `field-adapters.js:104-118`)
Draft keys overwritten from the result (first non-empty source in this order): `title` = editionTitle||displayTitle||title; `author` = editionAuthor|editionIdentity.editionAuthor|displayAuthor|author|authors.join(', '); `language` = normalizeBookLanguage(editionLanguage||displayLanguage||language); `publisher`; `publication_year` = editionYear||year||publication_year; `isbn` = editionISBN||isbn; `cover_url` = editionCover||displayCover||cover_url||coverUrl; `series`; `issue_number`; `media_type` = normalizeBookMediaType(editionMediaType||media_type||mediaType||'book'); `barcode`; `metadataTags`; plus `cover_path`, `cover_display_url`, `coverFile`, `coverPreviewUrl` cleared and `removeCover=false`. `status`, `is_read`, `lent_to`, `tags` of the draft are untouched. A chosen result also sets the community entity (`canonicalBook(result,{allowMetadata:false})`, uses `sourceIds`). If it had no cover, the cover lookup in 5.5 runs.

### 6.6 As-you-type field search (`components/book-field-search.js`)
Title and author inputs: after >= 3 trimmed chars and a 350 ms debounce call `GET /api/book-search?q=<text>&locale=<ui>&mode=fast&field=<title|author>&language=<searchLanguage>&country=<cc>` (note `country` may be an empty param); client cache 20 min / 100 entries; results re-ranked client-side with the same adapters; dropdown rows show cover thumb + title and a subtitle `author · publisher · language · year · isbn` (non-empty parts). States: "Searching…", "No matches yet. Keep typing to add it manually.", error "Search is unavailable. You can still type manually."; Enter picks the first row; Escape closes. Selecting calls 6.5. The language dropdown next to Title is `searchLanguageOptions` (B:176-181): "All Editions" (`all`, short "All") / "Turkish" (`tr`,"TR") / "English" (`en`,"EN") / "German" (`de`,"DE"); control label "Book Language" [bookSearchLanguage]; value kept in `sessionStorage['liquid-bookshelf:book-search-language']` (default `all`). This is a search filter only; it is not saved on the book.
The legacy lookup effect (B:991-1042): when `modal` is add/edit, suggestions are open (opened by Find Cover) and `bookLookup` is ready, after 280 ms it calls the same endpoint in `fast` mode (cache key `type:folded|lang|country|appLang|fast`); `showMoreEditions` re-runs in `deep` mode (once).

### 6.7 Barcode scanner (`components/barcode-scanner.js`)
Opened by the camera button next to ISBN ("Scan Barcode"). Formats: `ean_13, ean_8, upc_a, upc_e` (native `BarcodeDetector` when it supports all four; otherwise ZXing multi-format reader (`@zxing/browser`)); back camera preferred (`facingMode: environment`), ~180 ms frame interval, first accepted detection wins. A detection is accepted only if `detectIdentifier(rawValue, format)` is non-text and (not `unknown_numeric` or >= 6 digits). Camera errors: permission -> "Camera permission is required."; other -> "Couldn't access the camera." plus "You can type the identifier in the search field instead."; help text "Place a book or comic barcode inside the frame."; starting "Starting camera..."; success "Barcode found". On detection (`handleScannedIdentifier`, B:5058-5072): ignore repeats of the same `type:value`; close scanner; set lookup text to the value; set `draft.isbn = value` if `lookup==='isbn'` else `draft.barcode = value` (and `media_type='comic'` if `lookup==='comic'`); then `lookupBookIdentifier` (B:1773-1816): deep search with `language=all`: `GET /api/book-search?mode=deep&language=all&locale=<ui>&country=<cc>&isbn=<v>` (or `identifier=<v>&identifierType=<type>`); if `results[0]` exists it is applied exactly as in 6.5 (`found:true`; note it also overwrites `isbn/barcode` with the result's values); else the identifiers stay in the draft and the message is "No details found for this ISBN. Fill them in yourself." (isbn lookup) or "This barcode was scanned, but no matching edition was found. Complete the details manually." Progress message "Looking up edition..." / "Looking up identifier..."; invalid -> "Enter a title, author, ISBN, or barcode." Android: use ML Kit/CameraX with the same four formats.

### 6.8 Hot-topic / external book add (B:2449-2454)
`addExternalBook` opens Add Book prefilled with `title, author, publisher, isbn, language, publication_year, cover_url`; saving is the normal insert.

---------------------------------------------------------------------------------------------------
## 7. Book Detail, quick menu, bulk actions, export

### 7.1 Book Detail (`BookModal` mode `view`, B:5137-5154)
Header: sliding single line "<title> – <author>" + close X. Left column: large cover (full-size image or cloth cover), badges (detail variant: read, media, suggested/borrowed/"LENT", visible tags), a facts list showing only non-empty rows: "Publisher", "Language" (localized label), "Year", "Series" (`series` + ` #issue`), "ISBN". Action buttons: "Add to library" (external books only), "Edit", "Share" (social, if enabled), "Read"/"Unread" toggle (label shows the action: shows "Unread" when currently read... precisely `draft.is_read ? t('markUnread') : t('markRead')`), "Delete" (danger). Below: Google rating line, community rating, comments, personal notes. Preview-suggested/external books are read-only (no Edit/Read/Delete/notes).
Read toggle: optimistic, `from('books').update({ is_read }).eq('id',id).select('id,updated_at')`; on error the flag flips back and the friendly error shows (B:2878-2892).
Delete: confirm dialog title "Delete this book?" message "Are you sure you want to delete this book? This cannot be undone." buttons "Delete" (danger)/"Cancel"; then `from('books').delete().eq('id', id)`; then cover cleanup (5.4); notice "Book removed from your shelf."; the modal closes (B:3063-3092). Cascades remove tag links and the note.

### 7.2 Quick menu (hold or right-click a card; `BookMenu` B:5564-5605, aria "Book Actions")
Items in order: "Share" (only when social is active), "Read"/"Unread" (toggles `is_read`; same update as 7.1), "Mark as Owned" (only for `status==='suggested'`), "Edit" (opens the editor directly, no detail step), "Select" (enters selection mode with this book selected), "Delete" (danger, brick red, with the confirm dialog above). No "Find Cover", no "Lend".

### 7.3 Bulk selection (B:2147-2163, 2939-3061; `BulkActionBar` B:4472)
Selection mode: tap cards to toggle; the bar shows "{n} selected" (`selected`), "Select All" (all books in the current filtered list, not just the loaded page: `visibleBooks`), "Clear Selection"; selection ends when the last item is deselected. Groups: "Reading status": "Read", "Unread"; "Actions": "Share", "Find Covers", "Lend" [markLent]; danger: "Delete". All act on `selectedVisibleBooks` (selected ids intersected with the current filtered list):
- Read/Unread: `from('books').update({ is_read }).in('id', ids).select('id,updated_at')`; "Selected books marked as read." / "Selected books marked as unread."
- Lend: dialog then the update in 4.5 (skips borrowed).
- Delete: confirm "Delete selected books?" / "These books will be removed from your shelf." buttons "Delete"/"Cancel"; `from('books').delete().in('id', ids)`; cover cleanup for each path; "Selected books deleted."
- Find Covers: 5.5. Share: social module (out of scope).
Updated `updated_at` from the response is written back to local state so the next delta sync does not refetch.

### 7.4 Personal notes (`BookNotes` B:5647-5671, store B:1197-1209)
Section "Personal notes", status text "Private" / "Saving…" / "Saved" / "Couldn’t save" [notesPrivate/Saving/Saved/Error], placeholder "Only you can see these notes…", textarea maxLength 2000. Calls (signed in):
- load: `from('book_notes').select('body').eq('book_id', bookId).maybeSingle()` -> `data?.body || ''`
- save (debounced 900 ms after typing stops, on blur, and on leaving): text = trimmed body; skipped if equal to the last saved trimmed text; non-empty: `from('book_notes').upsert({ book_id, user_id, body, updated_at: new Date().toISOString() })` (conflict on PK book_id); empty: `from('book_notes').delete().eq('book_id', bookId)`.
Notes are never synced with the library list; only loaded when a book is opened.

### 7.5 Google rating: `GET /api/book-rating?isbn=<isbn>`
Shown in the detail view only when the draft has an ISBN. Cookie session. Response `200 {"average":number|null,"count":number,"source":"Google Books"}` (picks the volume with the most ratings among `isbn:<isbn>` matches, `fields=items(volumeInfo(averageRating,ratingsCount))`, `maxResults=5`); `400 {"error":"Enter a valid ISBN."}` (checksum-valid ISBN-10/13 required after stripping non 0-9X); upstream failure `200 {"average":null,"count":0,"unavailable":true}` (no-store); success is cached `public, s-maxage=86400`. UI renders only if `count > 0`: star icon, `average.toFixed(1)` bold, and "on Google Books ({count} ratings)" with `count.toLocaleString()`.

### 7.6 Community (public ratings/comments) (`components/book-community.js`, `app/api/community/route.js`, `lib/community/model.js`)
Visibility: ratings and comments are public to signed-in readers; server flag `LIQUID_BOOKSHELF_COMMUNITY_ENABLED=true` (on in Production since v3.0.0). If the flag is off: GET returns `{demo:false, available:false, myRating:null, summary:{average:null,count:0}, hasOlder:false, comments:[]}` (a Preview host gets demo data) and writes `503`.
Identity key (`canonicalBook` in `lib/community/model.js:1-18`, must be reimplemented identically for the key to match the server):
- parts = `isbnParts(book.isbn13 || book.isbn || book.editionISBN || book.isbn10)`; if valid -> `canonical_key = 'isbn13:' + parts.isbn13` (ISBN-10 converted to ISBN-13).
- else provider key `provider:openlibrary:<sourceIds.openLibraryEdition>` | `provider:google:<sourceIds.googleBooks>` | `provider:dnb:<sourceIds.dnb>` (only available for search results, not for saved books; saved books have no `sourceIds`).
- else (only if `allowMetadata`, default true) when ALL of title, author, publisher, language, year are non-empty after `normalizeSearchText` (server flavour, `lib/book-search/text.js`): `'metadata:' + [title(<=300 trimmed), author(<=300), publisher, language, publication_year||year, media_type||mediaType||'book', series, issue_number].map(normalizeSearchText).map(encodeURIComponent).join(':')`.
- else `null` -> the detail view shows "Community ratings aren’t available for this book yet." + "Add an ISBN or edition metadata in Edit Book to match it."
- entity object sent to the server = `{canonical_key, isbn13|null, isbn10|null, title, author, publisher(<=200), language(<=30), provider_identifiers{}|{openlibrary|google|dnb: id}, sourceIds{}, publication_year, media_type, series, issue_number, approximate: key.startsWith('metadata:')}`. (This `canonical_key` is unrelated to the DB column `books.social_canonical_key`, which hashes differently.)
**GET** `/api/community?key=<canonical_key>[&before=<ISO ts>&beforeId=<uuid>]` (key must match `^(isbn13:|provider:|metadata:)`, <= 1200 chars else `400 {"error":"Invalid book identity."}`; bad paging `400 {"error":"Invalid page."}`). Response `200`:
```
{ "available": true, "demo": false, "myRating": number|null,
  "summary": { "count": int, "average": number|null },        // average over public_book_ratings, half-star values 0.5..5
  "hasOlder": bool,                                             // more than 30 older comments exist
  "comments": [ { "id": uuid, "body": string, "created_at": ISO, "isOwn": bool,
                  "profile": { "username": string (default "Reader"), "avatarId": string, "avatarUrl": "signed url"|"" } } ] }  // oldest first, max 30 (newest 30, then reversed)
```
No entity yet -> same shape with empty values. DB failure `503 {"error":"Community is awaiting database setup."}`. `Cache-Control: private, no-store`. (Web UI ignores `hasOlder`/paging.) Under the hood: tables `public_book_entities`, `public_book_ratings`, `public_book_comments` (`20260917213952_public_book_community.sql`), RPCs `community_rating_summary(book_id)` and `community_profiles(user_ids)`.
**POST** `/api/community` (needs Origin, section 0) body `{ "action":"rating", "entity":{...}, "rating": 0.5..5 in half steps, or 0 to clear }` or `{ "action":"comment", "entity":{...}, "body": "<1..1000 chars trimmed>" }`; max body 16 000 bytes (`413 {"error":"Request is too large."}`). The server recomputes the key from the entity and compares: mismatch -> `400 {"error":"Choose a book with a stable identifier."}`; invalid rating/comment -> `400 {"error":"Invalid rating or comment."}`. Responses: rating `200 {"rating": number|null, "summary":{"average","count"}|null}`; comment `200 {"comment":{"id","body","created_at","isOwn":true,"profile":{"username","avatarId"}}}`. Cooldown trigger (rating 1 s, comment 5 s per user): `429 {"error":"Please wait a few seconds before posting again."}`; other failure `503 {"error":"Could not save community content. Try again."}`; flag off `503 {"error":"Preview demo cannot save ratings or comments."}`.
**DELETE** `/api/community` body `{ "commentId":"<uuid>" }` (own comments only): `200 {"deleted":true}`; `404 {"error":"Comment not found."}`; `400 {"error":"Invalid comment."}`; `503 {"error":"Could not delete the comment. Try again."}`.
UI: "Rating" header, average (1 decimal) + "{count} ratings" or "No ratings yet"; 5 stars with half-star precision, own rating "Your rating: {rating} / 5" with "Clear rating" (sends rating 0); rating updates optimistically (average recomputed locally by `summaryAfterRating`) and reverts on error with "Couldn't save your rating."; comments: "Comments" / "Comments are public to signed-in readers." / empty "Start the conversation.", composer placeholder "Write a comment…" with a counter `n/1000`, send disabled when blank; own comments have a trash icon -> confirm "Delete this comment?" / "It will be removed for everyone. This can't be undone." / "Delete"; optimistic removal, restored on failure with "Couldn't delete your comment."; send failure "Couldn't send your comment."; load failure "Couldn't load community activity." Friend comments (`isFriend`) exist only in demo mode.
Direct-Supabase alternative for Android (not what web does): `authenticated` has SELECT on the three public_book tables, INSERT on entities `(canonical_key,isbn13,isbn10,title,author,publisher,language,provider_identifiers)`, INSERT/UPDATE rating, INSERT comment body, DELETE own comment/rating (`20261102120000_community_rating_delete.sql`), EXECUTE on `community_rating_summary` and `community_profiles` (profile = username + profile_avatar_id only); avatar signed URLs are produced server-side with the service role, so the avatar image would need the route anyway.

### 7.7 Export (`exportLibraryToExcel` B:3094-3203)
Menu: account menu row "Export Library" [exportLibrary]. Query (all of the user's books, newest first; no paging): `from('books').select('*, book_tags(tags(*)), book_categories(categories(*))').order('created_at', {ascending:false})`. **Caveat:** no `.range`, so a PostgREST row cap (Supabase default 1000) would truncate large libraries; the web code does not handle it.
Workbook creator "Liquid Bookshelf". Sheet `Library` (frozen header, autofilter): columns **Title, Author, Status, Lent To, Reading Status, Tags, Language, Publisher, Publication Year, ISBN**. Row mapping: `Status` = "Lent" | "Borrowed" | "Owned" (every other status, including `suggested`, exports as "Owned"); `Lent To` only when lent; `Reading Status` = "Read"|"Unread"; `Tags` = non-`meta:` tag names joined `", "`; `Language` = localized label of the code, falling back to a language word found among the `meta:` tags (`Turkish`/`English`); `Publisher` = `publisher` or the first meta tag that is not the year, language, ISBN or a known category word; `Publication Year` = `publication_year` or a 4-digit meta tag; `ISBN` = `isbn` or a meta tag looking like an ISBN (`inferMetadataFromTags`, B:6888-6896). Sheet `Summary`: rows `Total Books`, `Owned`, `Borrowed`, `Lent`, `Read`, `Unread`, `Percentage Read` (fraction, formatted `0%`, cell B8). File name `<sanitized username or "LiquidBookshelf">-liquidBookshelf-<YYYY-MM-DD-HH-mm>.xlsx` (local time; sanitizer: NFKD, strips `<>:"/\|?*` and control chars, spaces -> `-`, trims leading/trailing dots, max 80). Notices: "Preparing export...", "Export ready.", failure "Export failed.". **There is no import feature.**

---------------------------------------------------------------------------------------------------
## 8. Things not determined / flags for the Android implementer
- Auth for the site's own `/api/*` routes is cookie-only (section 0): unclear how native should authenticate; needs a decision (send `sb-*-auth-token` cookie, or add bearer support server-side).
- Per-IP rate limits are in-memory per serverless instance; exact behaviour across instances unknown. Vercel Firewall rules may apply additionally (not in repo).
- The provider internals (`lib/book-search/providers/*`) and ranking (`candidates.js` score functions, lines 209-306) were not documented beyond their output; the response shape above is complete.
- `books.cover_version` / `cover_updated_at` are referenced by cache code but are NOT in any `supabase/migrations/*.sql` or `supabase.schema.sql`; treated as client-side/social-hydrated only. Hosted DB may differ from the repo (not checked; no network access).
- Base tables (books/tags/categories/book_tags/book_categories) are defined in `supabase.schema.sql`, not in `supabase/migrations`; hosted state not verified.
- Country (`country` search param) comes from the profile (another module).
- `findSingleCover` (B:2921) is dead from the user's point of view (not in quick menu); kept for reference only.
- Export has no paging (1000-row cap risk) and the year-validation fallback quirk (4.3) are web bugs/behaviours the owner may want fixed rather than ported.
