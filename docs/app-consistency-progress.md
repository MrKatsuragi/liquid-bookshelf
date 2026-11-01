# App consistency and safe spacing pass — 2026-10-01

Continues the preserved local source on `preview/feedback-owner-admin`, baseline HEAD `b3047e1f637fefecb57d20d2ce8e94d26b807dc0`. This pass does not enable the unpublished social backend or change hosted data.

## Changes

- One shared panel frame for Book Detail, Add/Edit Book, Profile and its child views, Reading Together/Friends/Inbox/Share, feedback composition and owner feedback details. Phone panels use the same inset viewport frame; desktop panels use an 800px maximum width. Small confirmations stay compact.
- Consistent 12px phone screen gutters, safe-area padding, rounded headers, 44px dismiss targets, wrapped long titles and bounded landscape scrolling.
- Menus use a common desktop width, readable row padding and bounds. Account menus remain reachable in short landscape screens. Book and custom select menus are portaled out of cards and clipped containers, measured and clamped while open, with a single scheduled placement update per frame.
- Grid and Covers cards have uniform dimensions. Grid reserves three title lines and two author lines, with wrapped status badges. Smaller cover rails give the title more space; three-dot and selection controls have separate space.
- The tablet toolbar collapse and its replacement view/sort controls now share the same breakpoint. Choosing a view in Filters works without unmounting its picker first.
- Share action footers stay reachable and do not cover the final list item. Inbox selection controls reserve their own space beside text. Long reader names cannot stretch rows outside panels.
- Feedback composition has a sticky dismiss header; owner details use the same panel frame. Existing authorization, validation and discard behavior remain in place.
- Covers view shares one visibility observer across titles. Offscreen titles do not animate or measure text; on-screen titles retain their existing readable overflow behavior. Opaque panel and touch popover surfaces avoid unnecessary background blur. Desktop shelf glass and the previous Safari dismissal/scroll protections are retained.

## Safety and delivery

Synthetic browser fixtures substitute local files only and restore their original bytes in `finally`. No real profile, social or library data is used for layout stress checks. No hosted Supabase schema, rows, storage, settings or migrations are changed. No GitHub push, main merge, tag/release or Production deployment. Frozen backups are untouched. All pre-existing local work remains preserved.

The final Preview is deployed once from the actual restored local source, using the existing linked Vercel project and existing Vercel login protection. Browser emulation verifies rendered WebKit and Chromium behavior but cannot certify every physical iOS release or memory condition.

## Final verification

All required local checks and the Preview delivery verification are complete.

### Additional issues found during cross-browser verification

- The CSS compiler retained only the prefixed blur declaration when the standard declaration came first. WebKit honored it, while Chromium fell back to the original glass blur. The declaration order now retains both compiled properties, and browser assertions verify opaque panels have no backdrop filter. This also prevents nested fixed confirmations from moving with a scrolled panel in landscape.
- Profile settings were releasing a borrowed persistent-cache avatar Blob URL during child navigation and dismissal. Temporary previews now track their own URLs separately. A real Blob URL regression test verifies borrowed images remain readable while temporary preview URLs are released; browser checks verify the avatar remains decoded after every Profile child flow.

### Completed checks at the pre-deployment checkpoint

- Full responsive matrix: 542 WebKit layout measurements across 375, 390, 393, 430, 768, 820, 1280, 1440 and 844px landscape, in light and dark themes.
- Final targeted checks after the cached-avatar and compiled-blur fixes: 178 WebKit and 178 Chromium measurements; matching panel frames, safe edges, readable uniform cards, sticky footer/list reachability, avatar survival and no runtime errors or horizontal overflow.
- Large library: 400 books on 393px and 1280px; 180 rapid scroll frames across Covers/Grid/List per viewport; no reloads, errors or additional library/signing/image traffic. Only 2 and 12 visible title measurements, respectively; no offscreen title animations. Keyboard menu navigation, selection and tutorial dismissal passed.
- Production-mode WebKit dismissal: 251 checks; 1/2/5 taps, nested navigation, body locks, listener/focus/document invariants and desktop glass retained.
- Unit regressions: 182 passed, zero failed. Lint passed. Dependency audit: no known vulnerabilities.
- Search API and Search v3 source are unchanged in this UI pass. The existing current-source benchmark remains 43 PASS, 1 external-provider degraded, 0 FAIL; no hosted cache writes were introduced for this pass.

### Final affected regressions

- Social/mobile: 505 checks passed. Covers visibility assertions now wait for the rendered visible/overflow state; fixed-time probes were racing WebKit painting. Long visible titles scroll and short titles retain their two-line layout.
- Book experience: 240 checks passed, including discovery cycling, editor entry, cancel/save, metadata suggestions, rating/comment demo, themes and URL stability.
- Persistent app cache: 42 checks passed. Second login reused cached books/images with zero row downloads, signing calls or image downloads; browser reopen retained the cache. Clearing local cache kept the daily pick and did not change hosted rows.
- Feedback: 66 checks passed, including phone/tablet/landscape dimensions, themed validation, retry, discard, repeated dismissal and double-submit protection.
- Sign-in form: 14 checks passed using intercepted local username responses; both Enter paths, required fields and submission lock. The test reads rendered keyboard-hint attributes because this Windows WebKit build does not expose their DOM properties. No real account login or hosted authentication mutation was performed for this UI pass.
- Final menu-resize regression: 68 WebKit and 68 Chromium measurements passed in both themes at 393px portrait and 844px landscape. First/last book menus and view pickers remain bounded immediately and after resize settles, including crossing the mobile breakpoint. Placement now uses CSS-clamped coordinates so the viewport bounds hold before the scheduled placement update.
- Final lint and real-source production build passed after all fixture files were restored. The production-mode dismissal harness build is not used as the delivered source.

Delivery complete: one normal Vercel Preview reached READY. Baseline HEAD remains b3047e1f637fefecb57d20d2ce8e94d26b807dc0; the preserved working tree intentionally contains local changes. No new commit or GitHub push is required for the direct-source Preview.


## Verified Preview delivery

- Preview URL: https://liquid-bookshelf-rmf6nio1x-vercel-team.vercel.app
- Deployment ID: dpl_redacted
- Target: preview. Status: READY, independently confirmed by Vercel inspection.
- One direct-source deployment was created for this pass; no retries, Production deployment or promotion.
- Existing Vercel authentication protection remains enabled. The user can open this normal link and sign into Vercel on their phone; no share/bypass link was created.
- Authenticated read-only homepage check returned HTTP 200. Actual deployed stylesheets include the shared panel dimensions, CSS-clamped menu coordinates and visible-title optimization.
- Hosted social endpoint returned the expected disabled response (HTTP 503, available false). No hosted social writes, migrations, schema changes or account changes.
- Branch: preview/feedback-owner-admin. HEAD: b3047e1f637fefecb57d20d2ce8e94d26b807dc0. Working tree intentionally retains existing and new local changes; Preview was built from that local source, not just HEAD.
- GitHub was not pushed; main, Production, hosted Supabase and frozen backups were not changed.

## Completion audit

The rendered responsive matrix proves uniform Grid/Covers dimensions, common app-panel frames, readable title/author/badge space, inset controls and bounded menus on phone/tablet/desktop and landscape in both themes. Dedicated resize checks prove bounds before and after responsive placement settles. The social/book/feedback/login suites prove the changed surfaces still work. The 400-book scroll stress, persistent-cache checks, ownership regression and production-mode repeated-dismissal checks cover the preserved performance/Safari/cache behaviors. Final lint, real-source build and deployed stylesheet/HTTP/READY checks prove the delivered Preview contains the verified UI. Physical-device verification remains the user's next review step; browser emulation is not a claim of exhaustive iOS hardware coverage.
