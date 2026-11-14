# Contract: home feed, reader profiles, feedback, phone navigation, design tokens

Source: repo `Liquid-Bookshelf` (v4.0.3). Paths are relative to repo root. `file:line` refs point at the code read. "unclear" = could not be determined from code (where looked is stated).

Legend: SB = Supabase (PostgREST/RPC/Storage with the user's JWT). API = Next.js route on Vercel (`https://www.liquidbookshelf.com`).

IMPORTANT AUTH NOTE for every API route below: routes build their Supabase client from **cookies** (`@supabase/ssr` `createServerClient`, `lib/server/social-session.js:5-8`, `lib/server/feedback-session.js:10-40`). No `Authorization: Bearer` handling exists in these routes (only the cron route reads a bearer, `lib/server/supabase-keepalive.js:6-9`). A native app therefore cannot authenticate to `/api/profile/*`, `/api/feedback/*`, `/api/social` with a JWT alone. Unclear whether sending the Supabase auth cookie manually works (cookie name/chunking by @supabase/ssr; not verified). Safe native alternatives: call the SB RPCs/tables/storage directly with the JWT (all contracts below list them), and use `/api/hot-topics` (no auth needed).

---------------------------------------------------------------------

## 1. Home feed ("Library highlights" / shelf feed)

Files: `components/library-highlights.js`, `lib/daily-book.js`, `lib/discovery-modules.js`, `lib/hot-topics.js`, `app/api/hot-topics/route.js`; wiring `components/bookshelf-app.js:3431-3462, 4022-4034`.

### 1.1 Cards shown (order)
`discoveryModules({dailyBook, books, dateKey, hotBooks})` (`lib/discovery-modules.js:37-47`):
1. `today` = Today's Pick (the locked daily book). If the daily book is not "usable" (missing, `deleted_at` set, or `archived` truthy; `:19`) the whole feed is empty and the section is not rendered (`library-highlights.js:97` renders null when no `dailyBook`).
2. `again` = Read Again: one book from the reader's own library, **only if one exists**: pool = books that are `usable`, not already used (not the daily book), `status` not `lent`/`borrowed`, and `is_read === true`. Pick = `seeded(pool, "<dateKey>:again")` = pool sorted ascending by `fnv1a32("<dateKey>:again:<book.id>")` (ties by `String(id).localeCompare`), take first (`:14-17, :44`). `dateKey` = local date `YYYY-MM-DD` (`daily-book.js:1-6`). Stable all day.
3. 0..3 `hot` cards = Hot Topics (see 1.3), appended in the order the API returned them (en, tr, de), only entries with `external:true` and a title (`:45`).
So 1 to 5 cards. The prev/next counter is `"{n} / {total}"` (`library-highlights.js:198`); nav shown only if >1 card.

### 1.2 Today's Pick: exact algorithm
Hash `stableDailyHash(s)` = 32-bit FNV-1a over UTF-16 code units: `h=2166136261; for each charCode: h^=c; h=imul(h,16777619); return h>>>0` (`daily-book.js:13-20`). (Note `discovery-modules.js` hash iterates code *points* instead; identical for BMP.)

Eligible books `eligibleDailyBooks(books)` (`daily-book.js:22-35`): `id` present, `title.trim()` non-empty, `author.trim()` non-empty, no `deleted_at`, no `archived_at`, `status` not `'lent'` and not `'borrowed'`; sorted ascending by `String(id).localeCompare`. (Suggested-status books are NOT excluded by this function.)

Pool = eligible books with `!is_read`; if none unread, pool = all eligible (`:38-40`, and `:56-59`).

`selectDailyBook(books,userId,dateKey,previousDateKey)` (`:37-49`): `index = hash("<userId>:<dateKey>") % pool.length`; if pool.length>1 and previousDateKey given and `index == hash("<userId>:<previousDateKey>") % pool.length` then `index=(index+1)%pool.length`. (Used only without previousDateKey by the lock, so this branch is normally unused.)

Locking `lockDailyBook(books,userId,dateKey,storedToday,storedYesterday)` (`:51-65`):
- If `storedToday` has same `user_id`+`local_date` AND its `selected_book_id` is still an eligible book -> return `storedToday` unchanged (edits/read-status changes never reshuffle).
- Else `selected = selectDailyBook(books,userId,dateKey)` (no previous key); if pool.length>1 and `storedYesterday.user_id==userId` and `selected.id==storedYesterday.selected_book_id` then `selected = pool[(indexOf(selected in pool)+1) % pool.length]` (never same book two days in a row).
- Returns `{user_id, local_date, selected_book_id}`; `null` if no pool.
Storage: browser IndexedDB store `daily`, key `[userId, local_date]`, value = that object; rows older than yesterday are deleted on save (`lib/cache/private-library.js:130-140`). Native should use a local table keyed the same way. Only saved when `selected_book_id` differs from the stored one (`bookshelf-app.js:3448`).
When it runs (`bookshelf-app.js:3433-3451`): after auth + books loaded; if the library is not yet synced from the server and there is no stored lock for today, it waits (`if(!librarySynced && !today) return`). `dailyDate` = local date, refreshed by a timer at local midnight + 1 s (`:3454-3462`). Input `books` = the full in-memory library (all statuses/tabs, not the filtered view).

### 1.3 Hot Topics: `GET /api/hot-topics`
- Auth: none (no cookies read). No query params. `runtime=nodejs`. (`app/api/hot-topics/route.js:42-48`)
- Response 200 JSON: `{ "dateKey": "YYYY-MM-DD" (UTC), "books": [ HotBook, ... ] }`; 0 to 3 books in order: English, Turkish, German; failed languages are omitted. Headers: `Cache-Control: public, s-maxage=43200, stale-while-revalidate=86400` when books non-empty, else `no-store`.
- Client: `fetch('/api/hot-topics')`; non-OK -> no hot cards; cached per tab in sessionStorage key `liquid-bookshelf:hot-topics` = `{dateKey(local), books}` (`library-highlights.js:56-70`). Native: fetch once per local day, ignore errors.
- `HotBook` JSON keys (`lib/hot-topics.js:37-51` Google; `:64-78` Open Library): `id` (`"hot-<lang>-<sourceId>"`), `external:true`, `hotLanguage` (`en|tr|de`), `title` (<=300), `author` (comma-joined, <=300), `publisher`, `language`, `publication_year` (string), `isbn` (isbn13 else isbn10 else ""), `cover_url` (https), `description` (HTML stripped, <=1500; Open Library items: ""), `is_read:false`, `status:"owned"`.
- How picked (server, per UTC day `dateKey`): 
  - en and de: Open Library `https://openlibrary.org/search.json` with `q="language:<eng|ger> [-language:eng for non-en] first_publish_year:[<Y-1> TO <Y>]"`, `sort=readinglog`, `lang`, `limit=12`, fields list (`route.js:17-27`); `pickOpenLibraryHot`: keep works with key, title<=120 chars without `|`, cover (`edition.cover_i||work.cover_i`) and `author_name`; take first 5; choose by min `hash("<dateKey>:<work.key>")` (`hot-topics.js:56-79`). Cover URL `https://covers.openlibrary.org/b/id/<id>-M.jpg`.
  - tr: Google Books first (`/books/v1/volumes?q=<year>` then `roman <year>`, `orderBy=newest`, `langRestrict=tr`, `printType=books`, `maxResults=40`, optional key), `pickHotTopic`: needs id, title, thumbnail, language match (or unset), published date parseable as YYYY-MM[-DD] and not in future; smallest window of 31, 92, 183 days that has a book; choose min `hash("<dateKey>:<id>")`. Falls back to Open Library tr (`route.js:29-45`, `hot-topics.js:18-52`).
- Card label EN: `"Hot Topic · {language}"` (language = localized language name, e.g. German); copy: `"A popular new release in {language}."` (`lib/i18n.js:192-193`). TR: `Gündemde · {language}` / `Popüler yeni bir {language} kitap.`; DE: `Neu erschienen · {language}` / `Eine beliebte Neuerscheinung auf {language}.`

### 1.4 What each card shows / does
Layout (`library-highlights.js:171-201`): a bookshelf row of "spines" (decorative neighbours = other books from the library, `shelfFillers`: usable books not in the feed, sorted by `hash("<dateKey>:filler:<id>")`, first `perSide*2`, alternating left/right, depth 1 nearest; hidden on phones <=600px, `social-preview.css:~325`) with the feature books as spines in the middle. The active one is shown as a cover. Details block: label row (icon + label; for non-external books also the Read/Unread badge, read-only), title (serif, tappable), author, one-line copy (hidden on phones), prev/next arrows + `n / total`.
Labels EN (`lib/i18n.js:44`, `lib/social/messages.js:116-127`):
- today: label `"Today's Pick"`, copy `"Your shelf picked this one for today."`, icon Sparkles
- again: label `"Read Again"`, copy `"One you’ve already finished, ready for another visit."`, icon BookCheck
- hot: see 1.3, icon Flame
- section aria `"Library highlights"`; spine button aria: active `"Open {title}"`, others `"Show {label}"`; arrows `"Show previous: {title}"`, `"Show next: {title}"`; nav aria `"Discovery cards"`.
Interaction:
- Tap a non-active spine: runs the page-turn animation to make that card active (close 380 ms, move 460 ms, open 480 ms; reduced-motion 160/180/200; input ignored while busy) (`:22-23, :134-149`). Tap the active cover or the title: opens Book Detail (`openBookDetail`, `bookshelf-app.js:4030`). Swipe horizontally >=48 px and more horizontal than vertical*1.2 (touch/pen only): previous/next (`:150-163`); wraps around (modulo). Keyboard left/right arrows.
- Book Detail for a Hot Topic (`external:true`): read-only (no edit/read/delete/notes/share), shows an "Add to library" button (`t('addToLibrary')` = "Add to library") that opens the Add Book form prefilled with `title, author, publisher, isbn, language, publication_year, cover_url` (`bookshelf-app.js:2449-2454, 4207-4223`).
- While the library search box is non-empty on phones (<=600px) the feed is hidden (`social-preview.css:309`).
Cover tone: spine colour = average colour of the cover image (`lib/ui/cover-tone`), else cloth palette by id: `['#365a5c','#6d4c3b','#46566e','#5a6847','#76555b','#3e5148','#6b5f45','#4d4766']` index = (sum of code points of id) % 8; spine text default `#f4efe4` (`library-highlights.js:15-17, 51-53`). 4 binding styles `idSum % 4` (`:19`).

Phone feed sizes (<=600px, `social-preview.css:~314-335`): `--spine:13px; --gap:3px; --cover:80px; --h:120px`; two columns (cover/spines left, details right), padding 12/14 px, margin 8px 0 14px. Desktop: `--spine:36px;--gap:6px;--cover:150px;--h:225px`, card radius 20px, bg `--app-panel-surface` (`social-preview.css:221`).

---------------------------------------------------------------------

## 2. Reader profiles

Files: `app/(shell)/u/[username]/page.js`, `components/reader-profile.js`, `components/reader-profile-editor.js`, `components/image-adjuster.js`, `lib/profile/view.js`, `app/api/profile/books/route.js`, `app/api/profile/image/route.js`, `supabase/migrations/20261107000000..400_*.sql`.

URL: `/u/<encodeURIComponent(username)>` (`lib/profile/view.js:11`). `isProfileHandle`: trimmed string, 1-32 chars, no `/ \ ? # %` or control chars (`:9`). Username lookup is case-insensitive and trims: `lower(btrim(username)) = lower(btrim(handle))` (SQL). RPC also rejects handle longer than 64.

### 2.1 Database columns (table `public.profiles`)
Added in migrations: `bio text not null default ''` (check `char_length(bio) <= 280`), `favorite_book_ids uuid[] not null default '{}'` (check `cardinality <= 8`, raised from 4 by `...000400`), `profile_public boolean not null default false`, `banner_path text not null default ''` (check `banner_path='' or banner_path like user_id::text||'/%'`, `...000200`). Existing columns used: `user_id`, `username`, `avatar_path`, `profile_avatar_id` (preset avatar id when no uploaded picture), `app_language`, `created_at`.

### 2.2 RPCs (callable with anon or authenticated JWT: `grant execute ... to anon, authenticated`)
`public.reader_profile(handle text) returns jsonb` (final def `...000200:9-39`). Returns JSON `null` when: invalid handle, no such user, or access is null (signed out + profile not public). Otherwise object:
- Always: `userId` (uuid), `username`, `avatarId` (profile_avatar_id), `avatarRevision` (`md5(avatar_path)` or null), `bannerRevision` (`md5(banner_path)` or null), `access` (`"self"|"full"|"limited"`), `relation` (`"self"|"friend"|"sent"|"received"|"none"`), `public` (profile_public), `signedIn` (bool).
- Only when access != "limited": `bio`, `memberSince` (profiles.created_at timestamptz), `libraryVisible` (bool), `stats` = `{books, read, thisYear, friends}` (books = rows of the user with `status::text <> 'suggested'`; read = those with `is_read`; thisYear = those with `created_at >= date_trunc('year', now())`; friends = accepted friendships), `favorites` = array of ProfileBook ordered by position in `favorite_book_ids` (only books that still exist and belong to the owner).
`relation` meaning: `friend` accepted friendship; `sent` = viewer sent a pending request; `received` = pending request from them; `none`.

`public.reader_profile_books(handle text, read_filter text default 'all', search text default '', sort_by text default 'recent', page_offset integer default 0) returns jsonb` (final def `...000300:17-38`). Returns a JSON array (max **48** rows) of ProfileBook. Raises: `22023 "Invalid request"` if `read_filter` not in `all|read|unread`, `sort_by` not in `recent|title|author`, `page_offset<0 or >20000`, or `char_length(search)>80`; `42501 "Library unavailable"` if user missing or library not visible to viewer. Filter: owner's books with `status::text <> 'suggested'`; read filter (`is_read = (read_filter='read')`); search = folded match: `social_private.fold_search_text(title||' '||author)` contains `fold_search_text(search)` (lowercase; Turkish İ/I/ı->i, ç->c, ğ->g, ö->o, ş->s, ü->u, ß->ss, æ->ae, œ->oe, đ->d, accents stripped, every non-alphanumeric run -> single space; empty term = no filter). Order: `title` -> lower(title); `author` -> lower(author); then always `created_at desc, id desc` (so `recent` = newest first). Paging = `offset page_offset limit 48`.
Client rule for "more": next offset = `offset+48` iff the returned page has exactly 48 rows, else `null` (`lib/profile/view.js:36-39`).
Client sanitising before calling (`profileLibraryQuery`, `view.js:42-49`): unknown read -> `all`; search trimmed, cut to 80; unknown sort -> `recent`; bad offset -> 0.

ProfileBook JSON (`social_private.profile_book`, `...000000:46-51`): `{ id, title, author, is_read, media_type, created_at, cover_url, cover_revision }`. `cover_url` = the book's `cover_url` only if `cover_path` is empty AND it starts with `https://` AND does not contain `/storage/v1/`, else null. `cover_revision` = `md5(cover_path || coalesce(updated_at::text,''))` when the book has a private-storage `cover_path`, else null. Never exposed: notes, lending, paths.

Visibility (`profile_access`, `profile_library_visible`, `...000000:24-42`, null-safe fix `...000100`):
| Viewer | `reader_profile` | library (`libraryVisible`, books RPC) | images |
|---|---|---|---|
| owner (`reader==owner`) | access `self`, everything | yes | yes |
| anyone incl. signed-out, owner `profile_public=true` | `full` (bio, favourites, stats) | yes | yes |
| friend (accepted friendship), profile not public | `full` | only if per-friend sharing allows: `social_private.library_visible_to(owner, reader)` (not in my area; see social contract) | avatar/banner yes; covers only if library visible or cover is one of owner's favourites |
| other signed-in reader | `limited`: only `userId, username, avatarId, avatarRevision, bannerRevision, access, relation, public, signedIn` | no (`42501`) | avatar/banner yes |
| signed-out, not public | `null` -> "not available" page | no | no |
Default is private (`profile_public=false`); never public unless owner opts in.

### 2.3 Images: `GET /api/profile/image`
Query: `owner` (uuid), `kind` (`avatar|banner|cover`), `book` (uuid, required iff kind=cover), `v` (32-hex revision, cache-buster only, not validated by route). Build helper: `profileImageUrl` (`view.js:14-20`) requires owner uuid, `v` matching `^[a-f0-9]{32}$` and kind valid.
Server: `profile_asset(reader_id, owner_id, kind, book_id)` RPC (service-role only) decides access, then downloads from Storage bucket `avatars` (avatar, banner) or `book-covers` (cover) and streams it (`app/api/profile/image/route.js`). Accepts only image/jpeg|png|webp, <=5 MB; covers are re-optimised server-side. Errors JSON `{error}`: 400 `"Invalid image."`, 403/503 `"Image unavailable."` (42501 -> 403), 404 `"Image unavailable."`, 503 `"Profiles are unavailable."`. Cache: `public, max-age=3600, s-maxage=86400` if owner public else `private, max-age=3600`. Uses cookie session (see auth note) so signed-in viewers of non-public profiles need the cookie.
Native alternative: own avatar/banner = SB Storage bucket `avatars` path from `profiles.avatar_path` / `profiles.banner_path` via signed URL (the web app does `createSignedUrl(path, 3600)` for the owner, `bookshelf-app.js:2134`). For other people's images use this API (unclear if native may call it).
Avatar fallback order: uploaded picture (`avatarRevision`) -> preset avatar by `avatarId` (`lib/ui/default-avatars`, not covered here) -> initial letter of username uppercased (`page.js:54-60`).
Cover fallback (`ProfileCover`, `reader-profile.js:15-24`): `cover_url` (https), else `/api/profile/image?kind=cover` from `cover_revision`, else a "cloth" cover showing title (bold) + author small, background `clothColor(title)` (`lib/ui/cloth-color`, not read), also used when the image fails to load.

### 2.4 `GET /api/profile/books`
Query: `u` (handle, required), `read` (`all|read|unread`), `q`, `sort` (`recent|title|author`), `offset` (int). Calls RPC `reader_profile_books` with `{handle:u, read_filter, search, sort_by, page_offset}` (`app/api/profile/books/route.js`).
Responses (all `Cache-Control: private, no-store`): 200 `{ "books": [ProfileBook], "next": <int offset|null> }`; 400 `{error:"Invalid request."}`; 403 `{error:"Library unavailable."}` (SQL 42501); 503 `{error:"Library unavailable."}` other RPC errors, or `{error:"Profiles are unavailable."}`. Native: call the RPC directly instead (same params).

### 2.5 Profile page UI (what is shown)
Top bar (`page.js:64-76`): signed-in: left "Your library" (`profileBackToLibrary`) button with chevron+library icon (hidden on phones), centre logo + "Liquid Bookshelf", right Settings gear; signed-out: right "Sign in" (primary). On phones the bottom tab bar replaces "Your library" and the logo sits left (`app-consistency.css:~876-881`).
Banner (`page.js:79-84`): if `bannerRevision` -> image (cover-fit, `height: clamp(150px,26vw,280px)`, radius 20px, bottom dark gradient overlay so the white name stays readable); else if there are favourites -> a 4-column collage of the first 4 favourite covers blurred 14px, scale 1.25, opacity .75; else gradient `linear-gradient(135deg,#2f5550,#1f3a40 55%,#3b3530)`.
Head: round avatar (136 px; 84 px <=760px, 4 px border in panel surface colour) half overlapping the banner; name row on the banner (white, h1 clamp(1.6rem..2.3rem) desktop / 1.25rem phone, bold) with: own page -> "Edit profile" button; other's page -> relation chip (`friend` "Friend", `sent` "Request sent", `received` "Wants to be friends") or, if signed in and relation none, primary "Add friend" button; and a round "⋯" share menu (only if the username is a valid handle AND (self OR access full)). Under the banner: bio (shown if access full and non-empty; clamps to 3 lines with "…", tap toggles expand, whitespace preserved), "Reader since {date}" (`Intl` month long + year in app language), stats row `dd` number + `dt` label from keys `books`->"Books", `thisYear`->"This year", `read`->"Read", `friends`->"Friends" (only finite values; only when access full).
Sections (access full only): "Favourite books" (`profileFavoriteBooks`) grid: 8 columns desktop, 4 on phones; hidden when empty and not self; on own page when empty shows `"Don't forget to pick your favourite books!"` + inline link "Pick them" which opens the editor. "Library" with count (`stats.books`) when visible: filters bar then grid; if not visible: lock icon + `"{name}'s library is private."`. `limited` access: card `"Only {name}'s friends can see this profile."`. Profile missing/unavailable: `"This profile isn't available"` / `"It may be private, or the link may be wrong."`. Signed-out footer link: `"Start your own library"` -> `/`.
Library grid (`reader-profile.js:26-99`, CSS `app-consistency.css:845,881`): each item = cover (2:3, cover-fit, radius 6px), title (2 lines, .9rem; .8rem phone), author (1 line), small Read/Unread badge (`t('read')`/`t('unread')`). Grid `repeat(auto-fill,minmax(128px,1fr))` gap 20px 16px; **3 columns on phones** (<=760px) gap 16px 10px.
Filters (`:83-96`): segmented "Show": `All` (`profileAllBooks`) | `Read` | `Unread`; search box placeholder `"Search books"` (debounced 300 ms; clear button); sort dropdown label `"Sort"` with `Recently added` | `Title` | `Author` (`profileSortRecent/Title/Author`). Any change reloads page 1 (offset 0, replaces list); `More books` button (`profileMoreBooks`) appends the next page (de-duplicates by id), shown when `next !== null`. Errors: `"Couldn't load more books. Try again."`; empty: `"No books here yet."` (no filter) or `"No books match."` (filter/search active). Responses ordered by newest request wins (sequence counter).
Language of the page: signed-in user's `profiles.app_language` (en/tr/de) > cookie > country (`x-vercel-ip-country`) > Accept-Language > en (`page.js:92-96`). Native should use the app language setting.

### 2.6 Share menu "⋯" (`reader-profile.js:108-172`)
Items in order (EN labels): `Share a book` (only if relation friend; opens the pick-book flow for that friend), `Share profile link` (system share sheet with title + URL `<origin>/u/<encoded username>`; if no share API copies link and shows `Link copied`), `Share QR code` (opens dialog with QR of the same URL, 240x240 SVG, caption = path, button `Share image` which shares/saves a 720x720 PNG with white 48 px margin, file name `<username sanitized>-liquid-bookshelf-qr.png`), `Add friend` (when relation none and not self; signed-in -> `POST /api/social {action:'request', targetId:<userId>}`, shows `Request sent` / `Try again`; signed-out -> link `Sign in to add friend` -> `/`), `Unfriend` (friend only, danger colour; confirm text `"Remove {name} from your friends?"`, then social `remove-friend`). Own, non-public profile: note `"Only your friends can open this link. Choose Anyone with the link in Edit profile to share it with everyone."` (`profileShareFriendsOnly`; the code string in `lib/i18n.js:395` says that). QR dialog aria `Show QR code`; QR aria `QR code for this profile`.

### 2.7 On-page editor "Edit profile" (own profile only) (`reader-profile-editor.js`)
Fields and limits: Banner (image, optional), Bio (textarea, maxLength 280, shows `n/280`, placeholder `"A line about you as a reader"`), Favourites (0-8 books, hint `"Pick up to eight books. They open your profile page."`; full: `"Eight chosen. Remove one to pick another."`), Visibility radio: `Friends` ("Only friends see your profile. Your library follows your sharing choice for each friend.") vs `Anyone with the link` (`profilePublic`: "Anyone with your link can see your profile, favourites and books, even without an account."). Link at bottom `"Picture, username, email and password"` -> `/?open=profile`. Buttons `Cancel`, `Save changes` (disabled until something changed; `dirty` compares bio, isPublic, banner file/removed, favourite id order). Closing when dirty asks discard (`Discard`).
Favourites picker search: SB query as the user, 250 ms debounce (`:94-106`): `from('books').select('id,title,author,cover_url,cover_path,updated_at').eq('user_id', <me>).neq('status','suggested').or('title.ilike.<like>,author.ilike.<like>').order('title').limit(6)` where `like = '%' + term with chars \ % _ , ( ) . * : " replaced by space (trimmed) + '%'`. Already chosen books are hidden from results.
Banner pick flow: file chooser (`image/*`; non-image -> `"Choose an image file."`), then `ImageAdjuster` with `shape="banner" aspect=3 outputWidth=1800`, title `"Position your banner"`. Adjuster (`image-adjuster.js`): whole photo shown on a dark stage with an outline of the kept area (banner 3:1 outline up to 92% of stage width, or a circle at 78% of the smaller stage side for avatars) and the outside dimmed (`rgba(8,11,14,.58)`), drag to move, zoom slider 1..max(4, startZoom*2) step .01 plus -/+ buttons (+-0.25), pinch, wheel; the outline always stays filled; hint `"The outline shows what will be kept. Drag the photo to move it; zoom with the slider (or two fingers). Large photos are made smaller automatically."`; buttons `Cancel`, `Use photo`. Result = cropped bitmap (width min(outputWidth, source px), height = width/aspect) encoded WebP q .88->.5 (JPEG fallback) targeting <=900 KB. **No position/zoom data is stored; only the cropped pixels are uploaded.**
Save (`save()`, `:118-143`), exact sequence:
1. `update = { bio: bio.trim().slice(0,280), favorite_book_ids: [<uuid>...] (current order), profile_public: <bool> }`.
2. If a new banner: re-encode to JPEG (max width 1800 px, quality 0.85; `bannerBlob`), upload to Storage bucket **`avatars`** at path `<userId>/banner-<Date.now()>.jpg` with `{contentType:'image/jpeg', upsert:false}`; add `update.banner_path = <that path>`. If banner removed: `update.banner_path = ''`.
3. Read old `banner_path`: `from('profiles').select('banner_path').eq('user_id', <me>).maybeSingle()`.
4. `from('profiles').update(update).eq('user_id', <me>)` (RLS: own row). On failure: delete the just-uploaded file and show `"Couldn't save your profile. Try again."`.
5. If `banner_path` was part of the update and the old path differs and was non-empty: `storage.from('avatars').remove([oldPath])` (best effort).
Then close + refresh the page data.
Avatar (picture) is edited in the account window, not this editor: Storage `avatars` path `<userId>/avatar-<Date.now()>.webp`, WebP 512x512 q .86 (`bookshelf-app.js:2163-2190, 2288-2309`), upsert true, `cacheControl 60`; then `profiles.upsert({user_id, username, avatar_path: <path>|null, profile_avatar_id: <path ? null : presetId>, app_language,...})` and removes the previous file (`:2197-2251`). Allowed types jpeg/png/webp. Preset avatar ids come from `lib/ui/default-avatars` (not read).

### 2.8 Other profile endpoints
`/api/social` `{action:'request', targetId}` is used for Add friend (documented by the social contract). unclear: whether profile routes are feature-flagged (`profilePageUnavailable` = "Profile pages aren't switched on yet." string exists in i18n; the `/u` page itself renders without a flag check in `page.js`).

---------------------------------------------------------------------

## 3. Feedback (Report a bug / Suggest something)

Files: `components/feedback-form.js`, `components/feedback-menu.js`, `lib/feedback/model.js`, `lib/feedback/form-validation.js`, `app/api/feedback/[kind]/route.js`, `lib/server/feedback-handlers.js`, `lib/server/feedback-session.js`, migration `supabase/migrations/20260916161658_feedback_owner_admin.sql`. (Admin pages not documented.)

Entry: account menu section "Feedback" with rows `Report a bug…` and `Suggest something…` (`feedbackMenu*`); `kind` = `bugs` or `ideas`.

### 3.1 Fields (UI) and validation (`form-validation.js`, `model.js`)
Common: `title` (required, min 3, max 160 after trim), `description` (required, min 10, max 6000 after trim).
Bug (`kind=bugs`): + `expected_behavior` (optional, <=3000), `reproduction_steps` (optional, <=3000), `screenshot` (optional image jpeg/png/webp, <=3 MB), and `page_path` is added by the client (`window.location.pathname`; server keeps it only if one of `/`, `/feedback/bug`, `/feedback/idea`, `/admin/feedback`, else `/`).
Idea (`kind=ideas`): + `benefit` (optional <=3000), `category` (optional; one of `Library, Search, Social, Design, Account, Other`).
Client-side English errors: title<3 bug `"Give this bug a short title — at least 3 characters."`, idea `"Give your idea a name — at least 3 characters."`; title>160 `"Keep the title under 160 characters."`; description<10 `"Tell us a little more — at least 10 characters."`; >6000 `"Keep the description under 6,000 characters."`; optional text >3000 `"Keep this under 3,000 characters."`; screenshot >3MB `"Choose a screenshot up to 3 MB."`.
UI labels EN (`lib/i18n.js:88-139`): bug title `Report a bug`, intro `Found something that should definitely not be doing that? Tell us before it develops a personality.`; idea title `Suggest something`, intro `Got an idea that would make Liquid Bookshelf better? Throw it into the idea box.`; field labels bug: `Title` (placeholder `The short version of the mystery`), `What happened?`, `What did you expect to happen?` (Optional), `How can we make it happen again?` (Optional, placeholder `1. Open… 2. Tap…`), `Screenshot` (Optional; button `Attach a screenshot`; hint `JPEG, PNG or WebP · up to 3 MB`; `Remove`); privacy note `We include the app version, page, browser and time. Never cookies, tokens or location. Crop out anything private from screenshots.`; idea: `Your idea` (placeholder `What should we build next?`), `Tell us about it`, `Category` (Optional; `Choose a category`), `Why would this be useful?` (Optional). Buttons: `Cancel`, `Send report` / `Add to the idea box`, busy `Sending…`. Success toast: bug `Bug captured 🐛 We’ll try not to let it escape.`, idea `Idea added to the box 💡`. Generic failure `Couldn't send. Try again.`. Discard dialog (when dirty): title `Discard this report?` / `Discard this idea?`, message `Your unsent changes will be lost.`, buttons `Discard` / `Keep writing`.

### 3.2 Request: `POST /api/feedback/{bugs|ideas}`
- multipart/form-data (what the web client sends): part `data` = JSON string, optional part `screenshot` (file; bugs only). JSON body (`application/json`) with the same object is also accepted by the server (`feedback-handlers.js:99-108`).
- `data` JSON: bug `{request_id, title, description, expected_behavior, reproduction_steps, page_path}`; idea `{request_id, title, description, benefit, category}`. `request_id` = client-generated UUID (idempotency key; reused on retry within the same form, `feedback-form.js:94`); server rejects non-UUID with `"Invalid submission key."`. Empty strings are treated as null for optional fields.
- Server-side limits: body <= 4 MB (`"Request is too large."` 413); **Origin header must equal `<protocol>//<Host header>`** else 403 `"Invalid request origin."` (`feedback-handlers.js:24-31`); signed-in non-anonymous user from the cookie session else 401 `"Please sign in again."`; feature flag env `LIQUID_BOOKSHELF_FEEDBACK_ENABLED` must be `"true"` else 503 `"Feedback isn’t configured in this Preview yet."`; `submitter_label` is forced server/DB side to the user's email (DB trigger) -- never sent by client.
- Screenshot validation (`model.js:127-151`): 1 byte..3 MB (`"Choose an image up to 3 MB."`), magic bytes must be PNG/JPEG/WebP, the part's MIME type and the filename extension must match (`.png`, `.jpg|.jpeg`, `.webp`) else `"Screenshot must be a matching JPEG, PNG, or WebP image."`; screenshots on `ideas` -> `"Screenshots belong in bug reports."`. Server cleans the image (`lib/server/feedback-image.js`, not read) and uploads to private bucket `feedback` at `<userId>/bugs/<reportId>/<uuid>.<jpg|png|webp>`. Diagnostics added server-side from User-Agent: `device_info` (iPad/iPhone/Android/Windows/Mac/Linux/Unknown platform), `browser_info`, plus `app_version`.
- Responses: 201 `{ "ok": true }`; errors `{ "error": "<message>" }` with status: 400 validation (`"Title must be 3–160 characters."`, `"Description must be 10–6000 characters."`, `"Choose a listed category."`, `"Invalid form data."`), 401, 403, 404 `"Not found."` (bad kind), 413, 429 `"Please wait 10 seconds between submissions (up to 20 per hour)."`, 503 `"Your report could not be saved. Please try again."` / `"The screenshot could not be saved. Try again without it."` / `"Couldn’t send that right now. Please try again."`.
- Native alternative (direct SB, RLS allows it): insert into `public.bug_reports` columns `id,user_id,request_id,title,description,expected_behavior,reproduction_steps,app_version,page_path,device_info,browser_info,screenshot_path,submitter_label` or `public.feature_suggestions` columns `id,user_id,request_id,title,description,benefit,category,submitter_label` (column grants + policy `user_id = auth.uid()` and not anonymous; migration lines 77-82). Trigger enforces 10 s between submissions / 20 per hour (error code `P0001`), dedupes by `(user_id, request_id)`, and overwrites `submitter_label` with the email. Screenshot upload policy: bucket `feedback`, name must match `^<uid>/bugs/<uuid>/<uuid>.(jpg|png|webp)$` and the path must equal `screenshot_path` check. Bucket limit 3145728 bytes, MIME jpeg/png/webp. Unclear whether the team wants native to bypass the API (not stated).

---------------------------------------------------------------------

## 4. Phone navigation (<= 800 px)

Breakpoint: `@media (max-width: 800px)` (`app/app-consistency.css:1015`; JS comment `bookshelf-app.js:779`). Computers (>=801 px) use `components/desktop-shell.js` instead (not documented here).

### 4.1 Bottom tab bar (`components/mobile-tab-bar.js`, rendered `bookshelf-app.js:4105-4129`; only when signed in, hydrated, no account-setup pending, and not in bulk-selection mode)
Order and labels (EN): `Home` (house icon, `navHome`), `Friends` (users icon, `socialFriends`), centre round `Add` button (plus icon; aria/title `Add Book`), `Inbox` (bell icon, `socialInbox`), `You` (user avatar, `navYou`). Friends and Inbox appear only if social is active (feature flag). aria-label of the nav: `Main navigation`.
Actions:
- Home: closes menus/settings/social panel and scrolls to top (smooth). On `/u/*` pages (embedded) it navigates to `/`.
- Friends / Inbox: `openSocialPage(kind)` -> opens the Friends / Inbox full page over the library (closes other overlays; no-op if already open at top level). Current tab highlighted via `socialPanelKind`.
- Add: closes settings/social panel, opens Add Book (`openAddBook()`).
- You: link to own profile `/u/<username>` (taps on it while already on it just scroll to top and close overlays); if the user has no username yet, opens the account window (`modal='profile'`) instead. Avatar 24 px, ring when current.
- Badge: on Inbox icon, count = `social.count` (unread notification/request count; from the social hook, defined in the social contract), shown when >0, text `socialBadgeText(count)` = `"9+"` if >9 else the number (`components/preview-social.js:16`); aria-label `"{count} notification(s)"` (`"1 notification"` / `"{count} notifications"`), else `Inbox`. Haptic: `lightHaptic()` on every tap.
- Current-tab logic: Settings open -> `settings`; social panel friends/inbox -> that; embedded -> `you` when on own profile; else `home`.
Look: floating pill, fixed bottom `10px + safe-area`, left/right 12 px, max width 520, height 64, radius 999, 1 px border; tab width 60/height 54, label 11 px bold; Add disc 58 px circle raised 22 px with 5 px surface-coloured ring; badge 18 px red `#c4554a` circle, white 10 px bold text (`app-consistency.css:1020-1039`, `social-preview.css:59`).
Tab bar colours: light bar `#f2f5f3`, border `rgba(19,40,56,.14)`, inactive text `#60737b`, Add disc `#132838`/white; dark bar `#1e242a`, border `rgba(235,246,248,.12)`, inactive text `#a9bcbf`, Add disc `#cddce0` with `#142027` icon.

### 4.2 "Sort & View" button -> now "Filters" sheet
The CSS comment still says "Sort & View" but the code is a **Filters** button: top-bar icon button (sliders icon, aria/title `Filters`) at the right end of the phone toolbar; a dot (`#c4554a`, 9 px) shows when read/ownership/type filters are active (`bookshelf-app.js:3926-3950`). The toolbar on phones = [logo] [search box] [Filters button]; the old right-hand toolbar is hidden.
Sheet (`FilterSheet`, `bookshelf-app.js:6945-6985`): bottom sheet (radius 22px 22px 0 0, width min(640px,100%), max height min(86dvh,720px)), title `Filters`, `Reset` (when any filter active), close X. Groups of chips (`:3360-3372`):
1. `Sort` (single-choice, always one active): `Recently Added` (`recent`), `Title A–Z` (`title-asc`), `Title Z–A` (`title-desc`), `Author A–Z`, `Author Z–A` (`bookshelf-app.js:164-170`; labels `recentlyAdded`, `sortTitleAsc/Desc`, `sortAuthorAsc/Desc`). Sort is by `created_at` desc / title / author with `localeCompare` (`:3422-3428`).
2. `Reading`: `Read`, `Unread` (tap active chip again to clear; `readFilter` all|read|unread).
3. `Ownership`: tabs with group `ownership` (My Library/All, Owned, Lent, Borrowed...; exact list `baseTabs`, not read; Owned = not borrowed, not suggested, not preview_suggested, `:3417`; toggling an active chip returns to `all`).
4. `Type` (only if the library contains comic/graphic_novel/manga books or a type filter is set): `Book` (media_type book/''/null), `Comics` (comic, graphic_novel), `Manga` (manga) (`:134-138, 3215-3218`).
5. `Library View` (single-choice): `List`, `Grid` (value `medium`), `Covers` (value `cover`) (`:171-175`).
Footer primary button `Show {count} books` / `Show 1 book` (closes the sheet; the list updates live while tapping). Reset = readFilter all, ownership tab all, typeFilter all (sort/view unchanged).
Phone library grid (`globals.css:4106-4113`): `Grid` and `Covers` views = **2 columns**, gap 8 px; `List` = 1 column gap 6 px; book cover aspect ratio **2:3** (`globals.css:1599, 1623`, radius 6-8 px).
Persisted view/sort preferences: key `liquid-bookshelf:<userId>` in localStorage (`bookshelf-app.js:~493`, `preferenceKey` `:455`); exact schema unclear (not read in detail).

### 4.3 Other phone behaviour
Friends/Inbox/Settings are full pages under the bar; the profile "gear" opens Settings; the ☰ menu was replaced by the logo (goes to top of library). While the library search is non-empty the home feed is hidden (<=600 px).

---------------------------------------------------------------------

## 5. Design tokens for a native theme

IMPORTANT: styling is mostly hard-coded per selector, not a token system. Only a handful of CSS variables exist (below). CSS import order (`app/layout.js:1-5`): globals -> feedback -> book-experience -> social-preview -> app-consistency (last wins). Values below are the effective ones found; where two rules existed the later file wins.

### 5.1 Theme modes
Three preferences: `light`, `dark`, `system` (`bookshelf-app.js:195-199`, UI = radio group labelled `Appearance`, icons Sun/Moon/Monitor). Default `system` (`layout.js:22-23`). Resolved value stored on `<html data-resolved-theme="light|dark">` (+ `data-theme=<preference>`, `color-scheme`). Persistence: localStorage key `liquid-bookshelf:theme` (instant) AND Supabase Auth user metadata `themePreference` (`supabase.auth.updateUser({data:{themePreference}})`, read back from `user.user_metadata.themePreference` or `theme_preference`; `bookshelf-app.js:1819-1850`). Failure toast key `themeSaveFailed`. Native: store the same user-metadata key so web and Android agree.

### 5.2 CSS custom properties (the only real tokens)
| Var | Light | Dark | Where |
|---|---|---|---|
| `--app-panel-surface` | `#eef2ed` | `#22343b` | `app-consistency.css:11,19` |
| `--app-header-surface` | `#e8e3d4` | `#354e59` | `:12,20` |
| `--scrollbar-thumb` / `--scrollbar-track` | `#819b93` / `#e7eee9` | `#6c8987` / `#23363c` | `:9-10,17-18` |
| `--app-panel-radius` | clamp(1.125rem,2vw,1.75rem) = 18-28 px | same | `:4` |
| `--app-panel-padding` | clamp(.75rem,1.5vw,1.5rem) = 12-24 px | same | `:5` |
| `--app-panel-edge` | clamp(.75rem,2vw,2.5rem) | | `:6` |
| `--app-space` | clamp(.75rem,1.6vw,1.5rem) | | `:9` |
| `--app-panel-width` | min(80vw,76rem) | | `:3` |
| Profile/social "room" palette: `--room-surface` | `#edf2ed` | `#2b4146` | `app-consistency.css:766-767`, `social-preview.css:146,180` |
| `--room-edge` (borders) | `#d1dfd8` | `#455f5e` | same |
| `--room-accent` (teal) | `#527b74` | `#9dbdb0` | same |
| `--room-muted` | `#657c77` | `#b6cbc2` | same |
| `--tabbar-height` | 64 px (<=800px) | | `app-consistency.css:1016` |
z-index tokens `--z-toolbar:40 --z-popover:80 --z-modal:100 --z-toast:110 --z-confirm:120 --z-tour:1650` (`globals.css:2-8`; not needed natively).

### 5.3 Colours (hard-coded; light | dark)
| Role | Light | Dark | Ref |
|---|---|---|---|
| Base text | `#182433` | `#edf3f4` | `globals.css:9`, `:3128` |
| Page background | gradient `#e3eae7 -> #dae4e1 -> #e2e4e6` (135deg; fallback `#eef6f8`) | gradient `#171b1f -> #20262b -> #181d22` (fallback `#171b1f`) | `globals.css:28-31`, `:3132-3137` |
| Glass panel | bg `rgba(247,250,248,.7)`, border `rgba(19,40,56,.12)` | bg `rgba(37,44,50,.66)`, border `rgba(235,246,248,.14)` | `globals.css:141-146`, `:3139-3143` |
| Panel (dialog/sheet/feed card) | `#eef2ed` (`--app-panel-surface`) | `#22343b` | above |
| Panel/dialog header bar | `#e8e3d4` (`--app-header-surface`; actual panel headers use `--app-panel-surface` with a 1 px hairline `color-mix(currentColor 12%, transparent)`, `app-consistency.css:51-62`) | `#354e59` | |
| Top bar / toolbar / tab bar surface | `#f2f5f3`, border `rgba(19,40,56,.14)` | `#1e242a`, border `rgba(235,246,248,.12)` | `globals.css:1040-1054`, `:3151-3155`, `app-consistency.css:1020-1021` |
| Bar backing strip (behind sticky toolbar) | `#e3eae7` | `#1b2024` | `app-consistency.css:769-770` |
| Quiet slate control (top-bar buttons, search) | bg `#e9efec`, border `rgba(19,40,56,.12)`, text `#152838`; hover `#dfe7e3` | bg `#2b353b`, border `rgba(235,246,248,.10)`, text `#eef4f5`; hover `#33404a` | `app-consistency.css:1145-1153` |
| Muted text | `#60737b` (labels/inactive tabs), `#657c77` (`--room-muted`), `#516973` (author) | `#a9bcbf`, `#b6cbc2` | `app-consistency.css:1022-1023`, `globals.css:1509-1513` |
| Teal accent | `#527b74` (`--room-accent`), icons `#3e7468`, focus ring `#4c9293` / `#4998a6` | `#9dbdb0`, icons `#9dc6b6` | |
| Primary button | bg `#132838`, text `#fff` (weight 900, radius 8, min-height 48) | bg `#cddce0`, text `#142027` | `globals.css:991-1000, 2606-2619, 3424-3434` |
| Quiet / "soft" button | bg `#eef3f0`, border `1px #b7c9c8`, text `#244452`, radius 10, padding 11x18, weight 700; hover `#dfeae5` | bg `#30434c`, border `#52686e`, text `#e3eeee`; hover `#3d555d` | `book-experience.css:108-111` |
| Ghost button | bg `rgba(19,40,56,.1)`, text `#132838`, min-height 40 | bg `rgba(255,255,255,.08)`, text `#edf3f4` | `globals.css:2625-2630`, `:3438-3441` |
| Filter chip | bg `#e9efec`, border `rgba(19,40,56,.12)`, text `#152838`, radius 12, height 38, 14 px 600; active bg `#132838` text `#fff` | bg `#2b353b`, text `#eef4f5`; active bg `#eef4f5` text `#142027` | `app-consistency.css:1271-1274` |
| Destructive (brick red) | text `#9a3324` / `#a3392b` on `rgba(154,51,36,.12)` (danger-button); accents/errors/badge/invalid field `#c4554a`; detail Delete border `rgba(154,51,36,.32)` | text `#f4a690` / `#f0a08f` on `rgba(170,62,40,.26)`; accent `#e07a6e`; detail Delete bg `rgba(150,52,40,.3)` | `globals.css:2631-2640, 3654-3659`, `social-preview.css:39-40`, `app-consistency.css:79-87, 1133-1134` |
| Badge Read (green) | bg `#d3f5dc`, text `#08642c` | bg `rgba(62,186,96,.22)`, text `#8ee6a3` | `globals.css:1785-1788, 3631-3635` |
| Badge Unread (magenta) | bg `#fbe0f5`, text `#8f1f78` | bg `rgba(214,64,190,.24)`, text `#f59ae3` | `:1790-1793, 3637-3641` |
| Badge Borrowed | `#fff1c8` / `#6b4d00` | `rgba(219,178,86,.2)` / `#f4d389` | `:1775-1778, 3618` |
| Badge Lent | `#e2f8f1` / `#0b6150` | `rgba(80,185,158,.2)` / `#91ead4` | `:1780-1783, 3623` |
| Badge media (comic/manga) | `#efe6d6` / `#6a4e2a` | `#4a4234` / `#ecdcc0` | `:1801-1804, 3627` |
| Tag chip | `#e8f0ff` / `#244c82` | `rgba(127,160,207,.2)` / `#c1d7ff` | |
| Success/available | `#2f8a5c` | `#5fc08a` | `app-consistency.css:88-90` |
| Avatar fallback | bg `#e8f0ff`, text `#244c82`, weight 900 | (not separately found) | `globals.css:580-591` |
| Book cover placeholder bg | `linear-gradient(135deg, rgba(255,255,255,.82), rgba(224,238,242,.72))` | `linear-gradient(135deg, rgba(58,68,76,.92), rgba(22,28,34,.82))` | `globals.css:1595-1606, 3606` |
| Image adjuster dim | `rgba(8,11,14,.58)` outside outline, outline 2 px `rgba(255,255,255,.92)` radius 10 | same | `app-consistency.css:1324` |
| Profile banner fallback gradient | `#2f5550 -> #1f3a40 55% -> #3b3530` | same | `app-consistency.css:~791` |
| QR background | `#ffffff` | `#ffffff` | |
Press feedback: pressed buttons scale to 0.96 and brightness 1.08; cards 0.985 (`globals.css:1830-1840`).

### 5.4 Typography
- Body/UI: `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (`globals.css:12-13`); Inter is not bundled in code read (no @font-face seen; unclear), so system sans in practice. Numerals: `font-variant-numeric: lining-nums` on profile.
- Serif display (`Georgia, 'Times New Roman', serif`; Georgia,serif): feed card title (`1.35-1.9rem`, bold, line-height 1.15; 1.05rem on phones), spine titles, Book Detail header h2 (26 px), panel headings Friends/Inbox h2 (28 px; later normalised to inherit sans 1.15-1.35rem bold in `app-consistency.css:59-61`), social book titles (17-19 px), rating average (2.25rem), daily-book title (`globals.css:1506,1519`; `social-preview.css:71,107,168,179,227`; `book-experience.css:60,183`). Profile name `h1`, section rules and panel titles use the sans (inherit).
- Sizes: badge 0.68rem/900; tab label 11 px/700; profile section rule label .78rem/700 uppercase letter-spacing .1em; profile stat number 1.9rem/700 (1.5rem <=420px); bio 1rem/1.55 (.92rem phone); card title 17 px.

### 5.5 Radii
Panels/dialogs 18-28 px (`--app-panel-radius`); feed card 20; profile banner 20; profile card/QR/image adjuster 20; bottom sheet top corners 22; toolbar/topbar 8; buttons: primary 8, soft 10-12, filter chip 12, search/controls 12; badges 6; covers 6 (profile/small) - 8 (large); avatars 50%; tab bar and chips pill 999; Add disc 50%; profile share menu 14; profile segment 12 (inner 9).

### 5.6 Spacing (typical)
Page gutters: app shell `min(1680px, 100% - clamp(28px,4vw,72px))`; profile page padding `clamp(16px,3vw,40px)`; profile sections gap 22; grid gaps: library phone 8 px, profile 16x10 (phone) / 20x16, favourites 8 px (phone) / clamp(10px,2vw,18px); toolbar padding 10, gap 10; badge gap 5, padding 5x7; button min heights 36-48 (touch targets 44+: tab bar items 54, chips 38/44, profile buttons 44). Bottom padding above the tab bar: `--tabbar-height + 22px + safe-area`.

### 5.7 Cover / card geometry
Book cover aspect ratio **2:3** (`aspect-ratio: 2/3`, `object-fit: contain` in library cards, `cover` on profile). Library phone: Grid and Covers = 2 columns gap 8 px; List = 1 column. Desktop: Grid `auto-fill minmax(260px,1fr)`, Covers `auto-fill minmax(180px,220px)` gap 16. Card radius 8. Profile library 3 columns phone / `auto-fill minmax(128px,1fr)`. Profile favourites 4 columns phone (two rows of 4) / 8 desktop. Feed phone: cover 80x120 (2:3), spine 13 px. Titled "cloth" cover (no image): colour `clothColor(title)` from `lib/ui/cloth-color` (algorithm not read here) with title + author text.

### 5.8 Unclear / not found
- Final cascaded colour of `Delete` buttons in every context (several rules at different files: `#9a3324`, `#a3392b`, `#c4554a`); use `#c4554a` as the accent and `#9a3324`/`#f4a690` as text-on-tint.
- Exact dark values for `.avatar`, `.tag-chip`, `.profile-chip` (profile chip uses `--room-edge` border, `--room-accent` text).
- `desktop-shell.js` styling (computers only) not covered.
- `lib/ui/cloth-color`, `lib/ui/default-avatars`, `lib/ui/cover-tone` algorithms not read.
