# Changelog

All notable Liquid Bookshelf updates are documented here.

---

## v4.3.2 — Fixes From Your Reports

### Fixed

- Computers: "See all" pages (Favourites and others) start beside the sidebar
  instead of sliding under it.
- Phones: the empty Inbox cards stack instead of running off the screen, and
  "You're all caught up" no longer shows while a friend request is waiting.
- Phones: Profile & Account no longer shows a gap above its top bar.
- Starring a book updates your profile's favourites, and no longer overwrites
  favourites picked in Profile & Account or on another device.

### Changed

- Home no longer shows the "Recently added" row while the books are already
  sorted by newest.

---

## v4.3.1 — Sign-in Fix

### Fixed

- Sign in: on laptop screens shorter than about 1,040px the About, Terms and
  Privacy links sit under the card again instead of covering the form; they
  stay pinned to the bottom edge only where the whole card fits above them.

---

## v4.3.0 — Computer Redesign

### Added

- Computers: a sidebar with Home, Discover, Friends, Inbox, your shelves (All
  books, Unread, Read, Lent, Borrowed), Add book and you at the bottom; / jumps
  to the search.
- The book page opens as a panel beside the library, which stays scrollable;
  clicking the same book again or changing page closes it.
- A mail-style Inbox (list and the chosen item side by side) and Settings with
  a section list.
- Add a book: search and form side by side, results in batches of 8 with Show
  more; pressing Add book again keeps the search.
- Arrow buttons on every sideways row; Home rows hold 36 books and Discover rows
  24; Share a book has a search and a cover grid.
- A favourite star on your book page; books on profiles open the book page.

### Changed

- Suggested by friends shows only books you haven't read.
- Calmer labels: only Read keeps a coloured chip; Lent, Borrowed, Suggested and
  comic types are quiet text; no all-caps labels; books you own on Discover get
  a small grey tick.
- Every page title on computers starts in the same place; the sidebar replaces
  the close buttons there; a bigger cover on the book page.
- Sign in scales up on big screens, with the language in the top-right corner.
- The Settings section is now called General; the tester button starts in the
  bottom-right corner.

---

## v4.2.0 — Phone Redesign

### Added

- A bar at the bottom of phones: Home, Discover, Add, Friends and You; the Inbox
  opens from the bell at the top.
- Discover: Today's Pick and rows of books to find (Open Library), in the
  language you choose; books on your shelf carry an "On shelf" tag, every book
  opens a book page, and the search at the top adds books.
- Friends page: your friends as pictures, Lent and borrowed, and invite links
  that make whoever opens them your friend (valid for 14 days).
- Comments: spoiler warnings, helpful marks, the commenter's stars, friends
  first.
- Notes open on their own page; every See all opens its own page.

### Changed

- New look on phones: black dark mode, Newsreader headings and Public Sans text,
  soft grouped lists in Settings and the Inbox.
- Home: Library title, filter chips, Recently added and Suggested by friends rows
  that fold away, Grid as soft cards and List as shelf-spine rows.
- A new book page and Add a book; Mark as read / unread on the main button.
- Profiles share one layout; up to 64 favourites.
- The barcode scanner uses the back camera at full HD, keeps focusing and starts
  at 2× zoom where the phone allows it.
- Text boxes no longer zoom the page on iPhone; menus open with short
  animations; the page stays still behind a book's menu, which you can drag down
  to close.
- English buttons and labels use sentence case.

### Security

- cross-spawn 7.1.2 (eslint) fixes the critical and two high audit findings.

---

## v4.1.1 — Speed & Security

### Changed

- Typing in the library search box no longer redraws the whole library, so it
  stays instant with thousands of books; book menus open faster too.
- Book search (Add Book) answers in about 2 seconds instead of about 5: when the
  first search is slow, the language and general searches start at once, the
  answer waits at most 2.5 seconds once books are found, and partial results are
  remembered for an hour.
- Vercel Speed Insights measures how fast pages load for readers.

### Security

- Next.js 16.4.5 and minimatch 11.0.10 (fixes published security advisories).
- An account can post at most 5 comments a minute.

---

## v4.1.0 — Profile & Account

### Changed

- Edit profile is gone: your username, picture, banner, bio, favourites and
  who can see your profile are all edited in Settings → Profile & Account and
  saved together with one Save Changes bar that slides in when something changed.
- Favourites: tap an empty slot to search your library in a small pop-up.
- The banner keeps one shape per screen type (2.5:1 on phones, 4.5:1 on
  computers), and the picker and the preview crop to that shape.
- Profiles have a share button; the full username is no longer cut off on phones.
- Light theme: clearer filter chips and softer coloured spines in the feed.
- On computers the Friends button heads the friends list in the side menu.
- A drawn cover keeps its colour while you type the title.

### Fixed

- Enter signs in on the Sign In page, also with autofill and password managers;
  on Create Account it moves to the next empty box.
- Usernames that only differ by 0/o or 1/l count as the same name.
- Favourites search treats İ, ı, I and i alike.

### Security

- Size limits on text saved to the database, per-account limits on books, tags
  and categories, and rate limits on profile and image requests.

---

## v4.0.4 — About Page

### Added

- A public About page (`/about`) that anyone can read without signing in:
  what Liquid Bookshelf does, why an account keeps your library safe on every
  device, how Google sign-in is used, and how to reach support.
- The sign-in page links to About, the Terms of Service and the Privacy Policy.

---

## v4.0.3 — Whole-Photo Positioning

### Changed

- The Position step for a profile picture or banner shows the whole photo,
  with an outline (a circle or the banner shape) of what will be kept and the
  rest dimmed. Drag the photo under the outline and zoom as before.

---

## v4.0.2 — Adjustable Photos

### Added

- Choosing a profile picture or banner opens a Position step: drag to move
  it, zoom with the slider, the buttons, the mouse wheel or two fingers; the
  frame shows exactly what will be kept.

### Fixed

- Photos of any size can be used: they are scaled down and compressed in the
  browser (no more "too large" for big phone photos).
- On small phones a long profile name ends in … without cutting off the
  bottom of letters like y, g and p.

---

## v4.0.1 — Narrow Screens

### Fixed

- Phones with narrow screens or zoomed-in text: the feed card keeps the arrows
  in place and shortens a long title to two lines instead of running it under
  the arrows.
- Profile library: All / Read / Unread and the sort button stay on one row on
  narrow screens (the sort button shows its icon); the counts shrink to fit.

---

## v4.0.0 — A New Look, Profiles & a Smoother Start

This overhaul was first published on 7 November 2026 as v3.2.0 and v3.2.1;
it is version 4.0.0.

### New layout

- Phones: a bottom bar with Home, Friends, a round Add Book button, Inbox (with
  its count) and your picture. The top bar has the logo, search and a filter
  button. Friends, Inbox and Settings open as full pages above the bar.
- Computers: a page header (menu, logo, round search, Add Book, Inbox, your
  picture), a row of filter chips and a side bar with Home, Friends (opened:
  your friends, Books / Comics / Manga) and Settings.
- Filters combine: sort, Read / Unread, Owned / Lent / Borrowed, Books /
  Comics / Manga and the view. Phones use a filter sheet with Reset and a
  Show N books button; a dot marks an active filter.
- Search suggests up to six of your books as you type; Enter or the magnifier
  filters the page.
- Moving between your library and profiles no longer reloads the app, and
  profiles show a loading screen at once.
- Back (swipe or the browser button) closes the open window or step first.
- Settings is one page: a Light / Dark / System switch, a language dropdown,
  country and region, Export library, feedback and sign out. Testers and the
  owner get an Admin section and a movable Tester tools button.
- On first visit the language follows your location (Türkiye: Turkish;
  Germany, Austria, Switzerland, Liechtenstein, Luxembourg, the Netherlands:
  German; elsewhere English).

### Profiles and friends

- Up to eight favourite books (one row on computers, two rows of four on
  phones). The bio shows three lines and opens on a tap.
- The profile ⋯ menu: Share a book, Share profile link, Share QR code (as an
  image), Add friend and Unfriend.
- Friend cards open the friend's page; Shared / Hidden, View Library and a ⋯
  menu (Share books, Unfriend) sit on the right.
- Book comments have their own section, public to signed-in readers.


### Added

- Profile pages: each reader has a page with a banner, profile picture, bio,
  counts, favourite books and their library with All / Read /
  Unread, search and sort. Edit profile opens on the page itself.
- Who can see your profile: friends only (the default; your library follows
  the sharing you chose for each friend) or anyone with the link. Share the
  link from the ⋯ menu: copy it, use the share sheet or show a QR code.
- Tap a friend's name to open their profile, or add someone as a friend
  from theirs.
- A red badge on Inbox (and the Reading together button) when a request or
  book is waiting; Ignore has an icon like Accept.
- Friends can be ordered by recent activity or A–Z.
- Books without a cover get a cloth-style cover with their title.
- Getting-started checklist for new accounts (add a book, open a book, add a
  profile picture, add a friend), with a small celebration when it's done.
- Forgot password? on the sign-in page sends a reset link; the link opens a
  window for the new password.
- Terms of Service and Privacy Policy pages. New accounts agree to them when
  signing up; existing accounts are asked once.
- Loading shows the shape of the page instead of a message, and buttons that
  save show three jumping dots while they work.
- Long libraries show the first books with Show more, so the page footer is
  always reachable.
- Back buttons in Friends, Inbox and Share whenever there is a previous step;
  X always closes.
- Edit opened from Book Detail has a Back button that returns there.

### Changed

- Your picture in the account menu opens your profile; the account window
  (picture, username, email, password, Google) has a cleaner grouped layout.
- The toolbar shows just your picture, without a tile behind it.
- Share steps can be opened by tapping their circles, with a Previous button.
- Find Cover shows its other covers right under the cover.
- Sign-up outlines missing fields in red and shows a check or cross for the
  username; Google accounts choose a username first.
- Clear cached library data is no longer in the menu (browsers can clear
  site data).
- Filters: All is now My Library, and a new Ownership section has Owned (without
  borrowed or suggested books), Lent and Borrowed.
- The feed shows only Read or Unread and never picks a lent or borrowed book.
- The Friends and Inbox tours walk through each part in three short steps; on
  phones the welcome tour opens Reading together to show where they are.
- Share keeps the friend step when you start from a friend, with that friend
  already selected.
- Every screen is translated into Turkish and German, worded like native app
  text with one term per idea.
- The app starts faster for returning readers: your profile shows at once
  while it refreshes, and the first requests run in parallel.
- Tutorials sit next to what they point at, stay in one place between
  toolbar steps and open the menu they explain.
- The filter menu uses the full height of the screen when it needs to.
- Series and issue number only show for comics, graphic novels and manga.
- Share shows its three steps as a stepper.
- Find Cover shows when it is searching and says when nothing was found.
- Errors are short plain messages instead of technical text; a crash shows a
  "Something went wrong" page with a Refresh button.

### Fixed

- Forgot password has its own email box again: typing into it works even when
  the sign-in box was empty or held a username.
- A password-reset link now opens only a Choose a new password page (in the
  sign-in page's layout). It never opens your library; saving the new password
  signs out on every device and returns to Sign in; Back to sign in leaves
  without changing anything.
- Each password box on the new-password page has its own show / hide button.
- Signing out always goes to the sign-in page, also from a profile page.
- Share QR code → Share image works: the picture is ready when the window
  opens, so the phone's share sheet (or a download on computers) opens at once.
- Covers in a friend's library load again (Open Library covers were blocked).
- Safari no longer selects text when you press and hold a book.
- Covers view, Book Detail and headers look the same as the rest of the app
  again in the live build.
- Limits on sign-in attempts and on search, cover and rating requests protect
  accounts and keep the app within its free-plan limits.

---

## v3.1.2 — Tutorials Remembered

### Fixed

- Menu tours are remembered in your account, so once you've seen one it
  stays dismissed on every device and browser, not just the one you used.
- The welcome tour can no longer come back because a device clock runs
  behind.

---

## v3.1.1 — Fresh Tutorials

### Changed

- Everyone sees the updated welcome tour once more, and every menu tour
  (Select mode, Book Detail, Add Book, Friends, Inbox) shows again the next
  time that menu opens. Skip or finish them as usual; they won't repeat.

---

## v3.1.0 — Search, Comics & a New Book Detail

### Added

- Comics and manga: detected from search results and shown as a type chip,
  with Comics and Manga filters when your library has them.
- Book Detail: a bigger cover, a one-line title that slides when it is long,
  Google Books ratings next to community ratings, and private personal notes.
- Feed: Today's Pick, Read Again and three popular new releases (English,
  Turkish, German); compact on phones.
- Per-friend library sharing: choose for each friend whether they can see
  your library. Friend requests now arrive in the Inbox.
- Short tutorials the first time you open Select mode, Book Detail, Add Book,
  Friends and Inbox; Reset Tutorials in the account menu shows them again.
- Search bar clear button.

### Changed

- Cards: tap the Read/Unread chip to switch it; press and hold (or
  right-click) a book for quick actions. The ⋯ button is gone.
- Read is green, Unread is magenta and Delete is brick red.
- Add Book: example text in every field, Title and Author required, a
  "Your copy" section for status and reading, and no separate Barcode field
  (the camera stores it; ISBN covers the rest).
- Grouped filter menu (Show, Reading, Lending, Type, Manage), matching
  sheet headers and heights, vintage book spines in the feed, flat Share
  footer.

### Fixed

- Search finds many more books, including Turkish titles, typos and title +
  author searches.
- iPhone crashes when opening and closing sheets quickly or scrolling a large
  library: lighter background scroll lock, small cover thumbnails, and covers
  far off screen are released.
- Tutorial highlights are sharp and no longer cover what they point at.

---

## v3.0.1 — Mobile Quick Fixes

### Fixed

- Tapping a title or author suggestion while adding a book now fills in the
  book on iPhone and iPad.
- Suggestions scroll above the on-screen keyboard instead of hiding under it.
- Sign-in: the username/email and password fields stay visible above the
  keyboard on phones.
- Selecting books on a phone shows one compact row (count, Select All, Clear,
  ⋯); the other actions open in a small menu that sits above the books.
- Ratings show the moment you tap a star; if saving fails, the previous rating
  comes back with a message.

---

## v3.0.0 — Friends, Feed & Fresh Look

### Added

- Friends: find readers by username, send and accept requests, and browse the
  shelves friends choose to share (read-only; your library stays private until
  you switch sharing on).
- Book recommendations: share one or several books with a friend, with an
  optional note. They arrive in the Inbox and join your shelf as Unread +
  Suggested, never as owned.
- A shelf feed above your library: Today’s Pick, Read Again, the book that has
  waited longest, and another pick — stable for the day.
- Public ratings (half stars) and comments on books, with your own comments
  and ratings removable.
- Report a bug or suggest an idea from the account menu, with an optional
  screenshot.
- Country / region preference for better edition ordering.

### Improved

- Title and author suggestions while adding a book: faster, more accurate on
  partly typed words, and showing distinct books before extra editions.
- A simplified, calmer design across the toolbar, grid cards, menus, editor and
  windows, plus a softer light theme.
- Mobile: clearer book menus, steadier windows and back navigation.
- Server functions now run next to the database in Frankfurt.

### Fixed

- Many layout and spacing issues on phones and desktop.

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
