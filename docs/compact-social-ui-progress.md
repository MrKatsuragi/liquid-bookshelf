# Compact social UI and pinned mobile search — Preview correction

Branch: preview/feedback-owner-admin
HEAD: b3047e1f637fefecb57d20d2ce8e94d26b807dc0
The existing dirty working tree is preserved. No new commit or push is created.

## Changes

- Search toolbar is pinned to the viewport, with a ResizeObserver reserving its actual height. No per-scroll React updates. Desktop WebKit's original sticky toolbar behaved correctly locally; the reported physical Safari behavior is addressed without claiming a proven engine-level root cause. Mobile/tablet toolbar surfaces stay unfiltered.
- The profile menu's placement effect produced --app-menu-* variables, but rendering read nonexistent top/left fields under --account-menu-* names. The correct style object now reaches the portal before paint. Phones use a compact right-anchored dropdown below the avatar, capped at 65dvh, with the toolbar visible above it.
- Grid removes the three-rem empty control rail and fixed title/author rows. Translucent three-dot controls overlay the top-left cover corner. Two mobile columns, three title lines, two author lines and contained badges remain. Measured compact cards are about 121px on the tested phone fixture and 166px on desktop; content can grow for real metadata/tags.
- Grid and tutorial clones share the same card styles and measured box. Clone outer margins are removed; controls retain appropriate context styling. Tutorial placement uses the actual text height instead of an estimate, and its controls retain keyboard focus.
- Modal headers use one inset rather than a double offset. Book metadata fills space beside the detail cover inside its existing column. Community retains its existing desktop column/mobile position.
- View and Sort popovers use 10rem/14rem widths and remain attached to their triggers.
- Friends, Inbox, Share, notices, Suggested badges and Discovery labels now use English/Turkish/German app translations. Personal messages, usernames and book metadata remain unchanged. Structured notice tokens coexist with original plain notices for existing controller consumers. The Community Friend badge also follows the language.
- The tutorial adds Discovery, Friends, Inbox and multi-book sharing; social steps only appear when the existing social gate allows them. Preview sharing remains local and retains existing book/friend preselection, Back, sticky Send and optional-message behavior.

## Verification

- 187 local regression tests passed, including translation-key/interpolation coverage and locale-independent demo outcomes.
- Lint passed. Dependency audit: no known vulnerabilities. Dependencies unchanged.
- 510 full WebKit measurements passed across 375/390/393/430/768/1280px and 844px landscape, both actual rendered themes. Cards, controls, menus, panel insets, sticky headers, editing, nested social flows and feedback surfaces remain bounded.
- 144 full Chromium measurements passed at 393/1280px in both actual themes; 84 additional popup resizing measurements passed.
- Focused WebKit checks cover all required phone widths and tablet/desktop, the 12-step tutorial, exact Grid/clone placement, compact avatar anchoring, translated search/read-only library/share/inbox flows and actual search/clear after scrolling. No new social requests, library/image traffic or runtime errors.
- 400-book rapid scrolling passed in phone and desktop Covers/Grid/List, with no reload/errors/additional library or image traffic. Visible-title work remained limited to visible cards.
- Persistent cache: 42 checks passed. Returning login reads zero full rows, signs zero URLs and downloads zero images; existing manifest sync remains. Browser reopening preserves the cache, and failed auth shows no cached private UI.
- Production-mode WebKit repeated-dismissal checks: 251 passed at 375/390/393/430/820px, with stable focus, locks, listener counts and document identity. Final restored-source production build passed after all fixtures were restored.
- Search v3, auth and server security sources are unchanged. Search's previously verified benchmark (43 pass, one external-provider degraded, zero fail) is reused; no hosted cache-writing search run is repeated.

## Delivery and safety

One normal protected Vercel Preview was created and independently confirmed READY. URL: https://liquid-bookshelf-mfzy1heex-vercel-team.vercel.app — deployment dpl_redacted. The Linux build passed, the authenticated homepage returns 200, anonymous access redirects to Vercel SSO (302), and the actual deployed CSS/JS contains the pinned toolbar, compact popovers and translated social/tutorial changes. Hosted social remains disabled (503, available:false). No retries. Existing Vercel account access is preserved, with no bypass/share URL.
No GitHub push, main merge/change, tag/release, Production deployment, hosted Supabase schema/config/data change, migration application or frozen-backup operation. Existing unapplied migration files are preserved.
Evidence and source hashes are in the ignored .git/compact-social-ui directory. Physical iPhone confirmation is the user's next check; automated WebKit is not an exhaustive hardware/iOS guarantee.
