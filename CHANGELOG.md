# Changelog

All notable Liquid Bookshelf updates are documented here.

---

## v2.3.3 — Security & Server Keep-Alive

### Security

- Updated Next.js to 16.4.3, fixing critical remote-code-execution advisories in
  image optimization and `use cache`, plus SSRF, denial-of-service and cache
  advisories.
- Patched vulnerable transitive dependencies (nanoid, js-yaml, uuid,
  brace-expansion, source-map-js).

### Improved

- A daily, authenticated keep-alive keeps the free Supabase project from pausing
  after a quiet week. It reads a single row and never touches covers, profiles
  or other personal data.

---

## v2.3.2 — Mobile Stability & Search Reliability

### Improved

- More reliable Google Books fallback and provider degradation handling.
- Safer Google OAuth session identity hydration before protected library data loads.
- More stable regional/language-aware edition discovery.

### Fixed

- iPad Edit Book outside-taps now close only the editor; the underlying book
  requires a separate tap.
- Mobile account, filter, dropdown, and three-dot menu dismissal now consumes
  the complete interaction instead of passing it through to the library.

---

## v2.3.1 — Mobile Input Stability

### Fixed

- Fixed site-wide mobile input focus instability that disrupted caret movement, text selection, long-press editing, and keyboard behavior.
- Dropdown dismissal no longer blurs unrelated active form controls while users edit text.

## v2.3.0 — Unified Search & Edition Metadata

### Added

- Unified book and comic discovery with ISBN, barcode, edition, language, publisher, and media-type metadata.
- Broader Google Books, Open Library, and Deutsche Nationalbibliothek edition lookup with Turkish and German language support.
- A simpler Add Book metadata form while retaining scanner and provider metadata internally.

### Improved

- Turkish, English, German, and all-language search ranking and filtering across editions.
- Search fallback behavior when an external provider is unavailable or rate limited.
- ISBN-only lookups and cover/edition enrichment.

### Fixed

- Degraded provider responses are no longer persisted as long-lived search-cache entries.
- Session recovery and stale-auth handling for protected library data.

---

## v2.2.0 — Auth, Search & Profile Polish

### Added

- Redesigned Sign In and Sign Up flows with Google OAuth.
- Username-or-email sign-in with case-insensitive username validation.
- Pre-auth language selection and improved auth language persistence.
- Connected Accounts, profile-picture editing, username availability checks, and custom-domain support.

### Improved

- Profile navigation, email/password account flows, and mobile password reveal behavior.
- Turkish book search, comic/manga discovery, edition ranking, and cover loading performance.
- Tutorial positioning and step transitions across desktop and mobile.

### Fixed

- Profile child-page crashes and password field state issues.
- False unsaved-change prompts after avatar editing.
- Password fields rendering `[object Object]` instead of their typed values.
- Stale tutorial positioning and assorted mobile, profile, and auth issues.

---

## v2.1.0 — Onboarding & Stability

A focused quality-of-life and stability update for onboarding, mobile editing, and large-library reliability.

### Added

- One-time onboarding tutorial for all users.
- Replay Tutorial from account settings.
- One-time What's New/update splash.
- Improved empty-library tutorial behavior.

### Improved

- Large-library scroll and state preservation.
- Background/app-switch behavior.
- Mobile language selector behavior.
- Mobile form input usability.
- Excel export cleanup.

### Fixed

- Tutorial completion persistence.
- Update splash persistence.
- Library jumping back to top during background refresh.
- Unsaved edit state being affected by background refresh.
- Mobile selector/dropdown persistence issues.
- Tutorial targeting on empty libraries.
- Skip Tour visual hierarchy.

---

## v2.0.0 — Liquid Bookshelf 2.0

The biggest Liquid Bookshelf update so far.

Version 2.0 focuses on a redesigned experience, much better book discovery, multilingual support, stronger mobile usability, improved customization, and a large number of quality-of-life fixes.

### Added

- Full interface support for English, Turkish, and German.
- Book search modes for All, Turkish, English, and German editions.
- Expanded book metadata including language, publisher, publication year, and ISBN.
- Much broader book and edition discovery.
- Improved Turkish edition support for series such as Saftirik, Metro, and The Witcher.
- Multiple cover choices with improved cover discovery.
- Custom uploaded book covers.
- Manual book language editing.
- Excel library export.
- Redesigned profile and account menu.
- Easier theme and language switching.
- Custom and built-in profile pictures.
- First-time interactive onboarding tour.
- Improved desktop layout with wider library views.
- Major mobile UI redesign and toolbar improvements.
- Improved book editing flow.
- Clickable book cards for faster editing.
- Improved lending and borrowing controls.
- Better handling of book metadata and edition information.
- Improved notification and confirmation dialogs.

### Improved

- Search ranking and edition matching.
- Turkish and German localized book results.
- Cover selection and duplicate-cover handling.
- Mobile Add/Edit Book layout.
- Mobile account and settings menus.
- Library view controls and sorting.
- Responsive layouts across phones, tablets, and desktop.
- Theme consistency across menus and dialogs.
- Book card sizing and cover display.
- Scroll position preservation after editing books.
- Profile synchronization across devices.
- Export file naming and structure.
- UI text and translations across all supported languages.

### Fixed

- Book edits no longer jump the page back to the top.
- Three-dot book action menu interaction.
- Mobile menu dismissal accidentally opening book cards underneath.
- Horizontal scrolling issues on mobile.
- Mobile settings menus appearing outside the viewport.
- Edit menus appearing behind the toolbar.
- Cover uploads and cover removal flow.
- Book metadata not persisting correctly.
- Missing or incorrect delete confirmation text.
- Lending dialog input styling.
- Duplicate or stale language-search results.
- Turkish edition titles being replaced by English titles.
- Search regressions affecting Metro and The Witcher editions.
- Duplicate cover entries in cover selection.
- Long-lasting selected-book notifications.
- Mobile tutorial positioning and highlighted controls.
- Various modal, popover, toolbar, and z-index issues.

---

## v1.0.0 — First Stable Release

The first stable public version of Liquid Bookshelf.

### Added

- Final Liquid Bookshelf branding, logo, and app icon.
- Private personal libraries with account synchronization.
- Book add, edit, delete, search, sort, and filter workflows.
- Automatic book title, author, and cover lookup.
- Read and Unread tracking.
- Owned, Lent, and Borrowed states.
- Lending workflow with borrower information.
- Tags and custom categories.
- Bulk book actions.
- List, Grid, and Large Cover views.
- Light, Dark, and System themes.
- Built-in profile avatars.
- Custom profile picture support.
- Email confirmation flow.
- Cross-device profile synchronization.

### Improved

- Mobile navigation and segmented controls.
- Profile editing and save/discard behavior.
- Authentication reliability.
- Responsive layouts.
- Account synchronization.

### Fixed

- Oversized authentication cookie issues.
- Profile image storage issues.
- Browser-native prompts replaced with in-app dialogs.
- New-user profile creation flow.
- Various mobile layout and toolbar issues.

---

## v0.5.0 — Beta

The main beta and stabilization milestone before the first stable release.

### Added

- Personal book library.
- Book search and management.
- Automatic cover lookup.
- Read and Unread tracking.
- Owned, Lent, and Borrowed states.
- Tags and categories.
- Multiple library views.
- Theme support.
- Profile avatars.
- Email confirmation.

### Fixed

- Profile image synchronization.
- Authentication cookie size problems.
- Profile save/discard behavior.
- Mobile toolbar and control layout.
- New-user profile creation.

---

> Older beta work is preserved here for historical reference, but `v1.0.0` and newer represent the stable Liquid Bookshelf releases.
