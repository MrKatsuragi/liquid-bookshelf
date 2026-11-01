# Fluid layout and sign-in correction — Preview only

Baseline branch: `preview/feedback-owner-admin`.
Baseline HEAD: `b3047e1f637fefecb57d20d2ce8e94d26b807dc0`.
The existing dirty tree was preserved. Delivery uses current local source, not only the baseline commit.

## Changes

- Grid and Covers book actions sit at the top left. Grid reserves a separate cover rail below the control, preserving title space and the touch target. Covers hides the menu while its selection control uses the same corner.
- Grid covers grow moderately: 42–48px on phones and 76–96px on larger screens. Titles retain three lines and authors two. Status and tag badges wrap inside the card; Covers cards grow with their badge rows.
- Panels use viewport-based widths capped for wide desktops. Panel padding, surrounding gutters and content gaps scale with viewport width; phone safe-area insets and minimum touch/gutter sizes remain. Desktop content determines height; phone panels share a consistent viewport frame.
- Sticky headers remain inset from the panel edge. Space below each header reserves its sticky offset so initial content is not hidden under it. Symmetric scrollbar gutters and full-width Profile/social content remove uneven side gaps.
- Floating menus clamp their coordinates and dimensions to the viewport immediately, including during resize. Narrow screens use the existing bottom placement. Account placement measures its actual width.
- Scrollbar tracks and thumbs inherit light/dark colors. System overlay-scrollbar rendering remains controlled by the OS where applicable.
- Sign In shows preparation/loading text and a spinner, blocks duplicate submission and preserves form semantics/Enter behavior. Typing during initial auth readiness is no longer erased by the initial signed-out reset.
- SDK auth notifications remain synchronous; session settlement is queued after the SDK releases its notification. A fresh credential response with matching account/token held only in memory replaces duplicate user validation, while restored/OAuth sessions still validate normally. Existing server authorization is unchanged.
- Auth transport has a 20-second request timeout; username requests are also bounded. Library, cover, avatar and storage transport keep their previous behavior. A service failure restores the Sign In button for retry.
- Every shared password field includes a themed Caps Lock hint and an accessible description. Existing show/hide and caret behavior remain.

## Evidence

- Unit regressions: 185 passed, zero failed.
- Real local username API + actual browser Supabase SDK: seven scenarios passed (username, mixed-case username, email, unknown username, wrong password, resolver failure, stalled auth request). All network endpoints were loopback synthetic fixtures; no real account was used or modified.
- Loading/duplicate submission, Caps Lock hint and empty-password Enter focus passed within those integration scenarios. Restored-session auth validation passed.
- Email uses one auth token request and the existing connected-identity lookup; username additionally uses the SDK's session validation. Duplicate app-side validation and synchronous credential metadata cleanup were removed.
- Dependency audit: no known vulnerabilities.
- Chromium full flows: 284 measurements passed at 393, 1280, 1920 and 844px landscape, in both themes. Header/content separation, symmetric panel gutters, themed scrolling, cards, editor entry, social navigation, footer/list reachability, Profile, Feedback, owner detail and runtime/URL/overflow checks are covered.
- Responsive menu bounds: 84 WebKit and 84 Chromium measurements passed, including immediate and settled placement before/after crossing the mobile breakpoint.
- Large library: 400 books at 393 and 1280px; 180 alternating rapid scroll frames across Covers/Grid/List per viewport. No reload, runtime error or additional library/image traffic; keyboard menu navigation, selection and tutorial dismissal passed. Visible-title probes remain limited to 2 and 12, respectively.
- WebKit full flows: 794 measurements passed at 320, 375, 390, 393, 430, 768, 1024, 1280, 1920, 2560 and 844px landscape, in both themes. The smallest measured initial header/content separation is 12px; sticky headers stay inset after scrolling. All app-panel frames, controls, cards and menus stay bounded with no runtime errors or horizontal overflow.
- Persistent app cache: 42 checks passed. Returning login reads zero full rows, signs zero URLs and downloads zero images; only the existing manifest sync runs. Cache persists after browser reopening and failed auth never exposes cached private UI.
- Sign-in form: 14 browser checks passed for missing fields, Enter focus/submission from both fields, button parity and double-submit protection.
- Lint passed against restored real source.
- Production-mode WebKit dismissal: 251 checks passed at 375, 390, 393, 430 and 820px, plus desktop glass preservation. Single/repeated close taps, internal Back, body locks, document identity, focus and listener counts remain stable.
- Final real-source production build passed after all temporary browser fixtures were restored. The delivered source imports the actual bounded auth fetch and normal app page.
- Search API/v3 source is unchanged. The previous current-source benchmark is 43 pass, one external-provider degraded, zero fail; this is reused evidence rather than a new hosted search run.

## Delivery and safety

One normal direct-local-source Preview was created for this pass and reached READY. Existing local work and HEAD were preserved; no new commit was created.
No GitHub push, merge, tag/release, Production deployment, hosted Supabase schema/config/data changes, or frozen-backup changes. Existing unapplied migration files are preserved and not executed.

## Verified delivery

- URL: https://liquid-bookshelf-mbi3fnavv-vercel-team.vercel.app
- Deployment: dpl_redacted
- Target: Preview. State: READY, independently confirmed by Vercel inspection. One deployment, no retries.
- Existing Vercel authentication remains: anonymous access redirects to Vercel SSO. Open this normal URL and sign in to Vercel on the phone. No share/bypass URL or protection setting change was created.
- Authenticated read-only homepage: HTTP 200. Actual hosted styles include fluid panel sizing, top-left actions, themed scrollbars, loading spinner and Caps Lock hint.
- Hosted social endpoint: HTTP 503, available false, backend disabled. No hosted social activation or mutation.
- Branch and HEAD remain as recorded above; the working tree is intentionally dirty. App-source hashes match the final verified source. The Preview includes that local source, not just the baseline commit.

## Requirement audit

| Requirement | Current evidence |
| --- | --- |
| Grid/Covers top-left three-dot controls | Both rendered view checks across the full responsive matrix; menu offsets and contained badges asserted |
| Natural, proportional panels and menus on phone/PC | Shared viewport/clamp sizing; 794 WebKit and 284 Chromium measurements across phone, tablet, desktop, wide desktop and landscape; 84 additional immediate/settled resize checks per engine |
| Header/edge and content overlaps fixed | Initial header/content gaps at least 12px; inset sticky headers after scrolling; balanced side gutters; all controls/cards/menus bounded |
| Themed scrollbars | Light/dark computed scrollbar colors and actual deployed thumb/track styles; OS overlay rendering may vary |
| Sign-in loading and faster handoff | Actual local API plus SDK integration, Enter/button parity and duplicate guards; redundant validation/metadata wait removed; stalled auth returns service error with retry enabled |
| Caps Lock warning | Shared field implementation, unique accessible hint IDs and real browser modifier-state checks |
| Moderate cover growth and natural tags | Measured cover widths and contained badges/tags in Grid/Covers; title/author space and uniform cards retained |
| Preserve cache, navigation and Safari protections | 185 unit tests, 42 cache checks, 251 production-mode dismissal checks and 400-book scroll stress; library/image traffic unchanged |
| Deliver a real normal Preview | READY ID/target inspection, homepage 200, deployed CSS verification and unchanged Vercel authentication |
| Safety | No push, main merge, release/tag, Production deployment, hosted Supabase change, migration execution or frozen-backup operation |

All current correction requirements are implemented and verified. Physical iPhone review is the next user check; automated WebKit is not an exhaustive claim about every hardware/iOS combination. The auth integration uses the real application endpoint and SDK with a local protocol fixture, not a real hosted account. Search source was unchanged and its prior benchmark was reused explicitly.
