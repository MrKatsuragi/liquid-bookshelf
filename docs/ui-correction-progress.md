# Compact menus, readable headers and Book Detail correction

Date: October 2, 2026. Existing branch: preview/feedback-owner-admin. HEAD: b3047e1f637fefecb57d20d2ce8e94d26b807dc0. Existing uncommitted work is preserved; no reset, new commit, merge or push.

## User-reported causes and changes

- The filter menu inherited a shared 17–23rem width. It now uses 13.5rem on desktop and 17rem for the mobile menu that also contains Sort and View. Existing 44px touch targets remain.
- Modal headers had nearly the same dark teal surface as their body. Book, Profile, Friends/Inbox and feedback headers now use a contrasting warm paper surface in light mode and muted blue ink surface in dark mode, with clearer eyebrow text and a subtle border. They remain unfiltered.
- Friends and Inbox inherited the 80vw shared panel width. Social panels now cap at 760px in desktop width and height. Six-book bundles use compact two-column rows instead of six full-width oversized rows. Phone panels retain their existing frame, nested navigation and scroll lock.
- Tutorial steps jumped between toolbar features, Discovery and library cards. Steps now follow the toolbar from left to right (mobile Sort/View are explained within the Filters group), then Discovery, book cards and sharing. Narration stays at a stable bottom position, with bounded measured placement and exact cached spotlight clones. A uniformly translucent, unfiltered card and transparent footer remove the solid rectangular footer patch.
- Add Book labels wrapped dropdown buttons and other controls. Editor field containers now describe controls without activating them; controls retain accessible names. Escape closes the open dropdown before the editor. The cover now shares a column with the title, author and main metadata, avoiding stretched text-field gaps. Search results flow directly below their field, preserving the search cache/debounce and preventing the next field from being covered.
- Desktop editor covers now grow from the old fixed width to 150–180px. Save Book uses its intrinsic compact width rather than a forced 300px flex basis. Phone cover sizing remains unchanged.
- One BookCommunity controller still manages all rating/comment loading and writes. Metadata and rating render in the left column, rating below metadata; only comments render on the right. No duplicate community fetcher was introduced. The read-only Suggested detail remains read-only.

## Verification

- Existing unit regressions: 187 passed, zero failures.
- Lint, production build and dependency audit passed; zero known vulnerabilities.
- Existing WebKit UI suite: 124 measurements across 393px and 1280px, both actual light/dark themes.
- Focused correction WebKit checks: 375,390,393,430,768,1280px; all 12 tutorial steps, exact clone geometry, compact filter, label-only clicks, real dropdown clicks, Escape nesting, search-to-metadata population, suggestions without gaps/overlap, rating below metadata, local rating/comment interactions and intrinsic Save width. 393px also completed English/Turkish/German social flows.
- Focused Chromium checks at 1280px: the same correction flows plus desktop two-column large Inbox bundles, Friends search/read-only library, contextual sharing and English/Turkish/German surfaces/tutorial.
- Local fixtures replace only the local homepage/auth client temporarily and restore their exact original bytes in finally. Synthetic actions do not touch hosted data. Focused flows recorded zero social API queries, unchanged library/sign/download counters, unchanged pathname, no runtime errors, and released scroll locks.
- Search backend, cache modules, dependency versions and auth paths were not changed in this pass. Prior no-hosted-credentials Search v3 benchmark remains 43 pass, 1 external-provider-degraded, zero failures; prior returning-cache regression remains 42 passed checks.
- Production-mode WebKit dismissal: 50 phone checks at 393px passed, no unsafe focus, unhandled errors, leaked listeners or retained scroll locks; desktop glass invariant also passed. The real source was restored and rebuilt afterward.
- Evidence: ignored .git/ui-correction/ and .git/ui-consistency/.

## Delivery

One normal local-source Vercel Preview reached READY, independently confirmed with inspect (target Preview / status Ready). URL: https://liquid-bookshelf-ha5tp5sk0-vercel-team.vercel.app . Deployment ID: dpl_redacted. Authenticated homepage and both served stylesheets returned HTTP 200; served CSS contains the new header colors, compact filter/social widths, enlarged editor cover, rating column and consistent tutorial surface. Vercel Authentication remains enabled for the normal phone link. No Production deployment, Supabase changes, migration application, GitHub push, main merge, release/tag or frozen backup operation.
