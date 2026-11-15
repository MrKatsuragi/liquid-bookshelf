# Liquid Bookshelf for Android: how the native app is built

A real native app (Kotlin + Jetpack Compose). It shares the website's backend: the same Supabase project
(Auth, Postgres with RLS, Storage) and the website's own `/api/*` routes on Vercel. Nothing is rendered in a WebView.

## Layout

```
android/
  build.sh                     build script (JDK, Android SDK, Gradle and the signing key live in ~/android-toolchain)
  tools/gen-strings.mjs        copies lib/i18n.js and lib/legal.js into assets (i18n.json, legal.json); fails if the app
                               uses a text key the website no longer has
  docs/contract-*.md           exact behaviour + backend contract of each website area (source of truth for screens)
  app/src/main/java/com/liquidbookshelf/app/
    App.kt, MainActivity.kt
    data/Backend.kt            Supabase client (`supabase`), `json`, Config
    data/SiteApi.kt            calls to https://www.liquidbookshelf.com/api/* with the session cookie + Origin header;
                               JsonObject.string/int/double/bool read single values out of an answer
    data/Session.kt            auth state, profile row, user metadata, language, theme
    data/Library.kt            the reader's books (StateFlow), sync, cache, read/delete, signed URLs; fetchAllPages
    data/Models.kt             Book, Tag, BookDraft, Profile
    ui/Theme.kt                palette (light/dark), t()/tr() translations
    ui/Components.kt           buttons, chips, badges, text field, ScreenScaffold, dialogs, toasts, covers, avatars
    ui/AppRoot.kt              Screen list, Nav, tab bar, SocialBadge
    ui/auth | ui/library | ui/social | ui/feed    the screens of each area
```

## Rules for all screen code

1. **Read the core first**: every file in `data/` and `ui/Theme.kt`, `ui/Components.kt`, `ui/AppRoot.kt`. Use what is
   there (`palette`, `t()`, `PrimaryButton`, `SoftButton`, `GhostButton`, `DangerButton`, `LbChip`, `Badge`, `ReadBadge`,
   `LbTextField`, `ScreenScaffold`, `Panel`, `PanelDivider`, `LbMenu`/`LbMenuItem`, `EmptyState`, `ConfirmDialog`, `Toasts`, `guarded`, `friendlyError`,
   `CoverImage`, `BookCover`, `Avatar`, `OwnAvatar`, `Nav`, `Screen`, `LocalBottomBarSpace`). Do not duplicate them and do
   not change their signatures. If the core lacks something every area needs, say so in your report instead of editing core files.
2. **Backend calls**: plain Supabase tables/RPC/storage through `supabase` (supabase-kt 3.9: `supabase.from("t").select { filter { eq("col", v) } }.decodeList<T>()`,
   `supabase.postgrest.rpc("fn", buildJsonObject { ... })`, `supabase.storage.from("bucket")`). Website routes through
   `SiteApi.get/post/delete/postMultipart` (they add the cookie and Origin; errors arrive as `ApiError(status, message)`).
   Follow the contract documents exactly: column names, payload shapes, action names, limits. Never send generated columns.
3. **Text**: every user-visible string comes from the website's dictionary: `t("key")` in composables, `tr("key")` elsewhere,
   placeholders as `t("key", "count" to 3)`. Find keys in `lib/i18n.js` and `lib/social/messages.js` (repo root). Only when
   no key exists may you write an English literal.
4. **Look**: dark reading-room style, rounded muted teal surfaces, serif (`Display`) for book titles and big headings. Colours only
   from `palette` (never Material defaults, never purple). Read = green badge, Unread = magenta, destructive = brick red
   (`DangerButton`, `palette.dangerAccent`). Phone-first: 2-column grids, touch targets >= 44 dp, lists must leave
   `LocalBottomBarSpace.current` free at the bottom (ScreenScaffold already does for its content).
4b. **Glass look (same as the website)**: the page gradient is painted once by AppRoot; do not paint `palette.bg` over it. Cards use
   `Modifier.glass(shape, tint)` (teal panels: `Panel {}`), icon actions use `GlassIconButton`, buttons/chips/badges take `icon =`.
   Bars are solid (`palette.bar`), as on the website's phone layout: no blur. Windows the website shows as teal panels (Friends, Inbox,
   book page, Add/Edit, Share, Account, Feedback) use `ScreenScaffold(..., panel = true)`; cards inside them use `Modifier.roomCard()`.
   Icons come only from `Lucide` (regenerate with `node android/tools/gen-icons.mjs`), never Material icons.
   Whole-page and first-list loading shows skeletons (`SkeletonBox`, `SkeletonLine`), never a spinner; spinners only inside busy buttons.
   Cards in a row must line up (`Row(Modifier.height(IntrinsicSize.Max))` + `fillMaxHeight()`).
5. **Navigation**: `Nav.go(Screen.X)`, `Nav.back()`. The system back button already pops the stack; screens with unsaved
   input add their own `BackHandler` + discard dialog. State that must survive leaving and returning (filters, scroll) goes in
   `rememberSaveable` or a small `object`.
   Settings and the pages opened from it (Account and its picture/email/password pages, Feedback, Terms, Privacy) are one
   window: build them with `SettingsPage(title)`, which shows a back arrow when there is a previous Settings page and an X
   that closes all of Settings (`Nav.closeSettings()`). Pages that must hide the bottom bar (Edit profile) are pushed screens.
6. **Errors**: never crash and never show raw backend text. Wrap calls in try/catch and use `Toasts.error(e)` or the exact
   message the contract names. Long work runs in `rememberCoroutineScope()`; buttons show `busy`.
7. **Not in the Android app** (leave out): welcome/menu tours, getting-started checklist, What's New splash, tester and admin
   tools, Google sign-in, desktop layouts.
8. **Gotchas**: compileSdk is 37, minSdk 26: do not call `removeFirst()`/`removeLast()` on lists (use `removeAt`), no APIs
   above 26 without a version check. Images: Coil 3
   (`coil3.compose.AsyncImage`). No new dependencies unless truly needed; if you add one, put it in `app/build.gradle.kts` and say so.
9. **Compile check** (the app cannot be run here; there is no device): from Git Bash run
   `bash android/build.sh :app:compileReleaseKotlin 2>&1 | grep -E "^e: |BUILD"` (from the repo root).
   Other areas are being written at the same time in other folders: fix only errors in your own files; if the only errors left are
   in another area's folder, wait a little and run again. Gradle may pause on a lock while another build runs.
10. **Hard limits**: do not change the website code, the hosted Supabase project, or any data; no network requests from your shell;
    do not read `.env*`; do not commit; do not touch `~/android-toolchain`.
