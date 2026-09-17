# Feedback and owner control room — Preview only

## Branch and scope

Feature branch: `codex/feedback-owner-admin-preview`.
Explicit baseline: security Preview commit `85fa1afa0d6ccf29a7c356fe801b24bf9ab4f3d1`.
This branch contains separate feedback commits; the security branch and main are
unchanged. The security patch is a deliberate prerequisite, not a silent merge.
App version remains 2.3.2. Roadmap items are not marked shipped.

## Database migration

`supabase/migrations/20260916161658_feedback_owner_admin.sql`

The migration creates:

- `public.bug_reports`: title, description, expected behavior, reproduction steps,
  user identity, diagnostic metadata, private screenshot path, status, notes,
  archive state, timestamps and a per-user idempotency key.
- `public.feature_suggestions`: title, description, benefit, category, identity,
  status, private notes, archive state, timestamps and idempotency key.
- `feedback_private.owner`: one owner UUID referencing `auth.users`.
- Private identity, cooldown and timestamp helpers; a boolean-only owner RPC.
- A dedicated private `feedback` Storage bucket (3 MB, JPEG/PNG/WebP only).

No owner UUID is embedded in the migration. It fails closed until configured.
The migration was executed only in the isolated in-memory PostgreSQL test harness,
with synthetic auth/storage schemas and synthetic users. It was NOT applied to
any hosted Supabase project. Only the existing project was found, with no branches.

## RLS and grants

Both feedback tables enable RLS and explicitly revoke default public/anon grants.
Authenticated users can insert their own rows only; `user_id = auth.uid()` is
checked in RLS and by the trigger. Anonymous sign-ins are excluded. Insert column
grants exclude status, admin notes, archive state and timestamps. The trigger
replaces the submitted label with the authenticated user's email from auth.users.

SELECT and UPDATE policies allow only the owner. Column UPDATE grants are limited
to status, notes and archived_at. Normal users cannot read even their own rows in
this first version, so admin_notes cannot leak through direct REST queries.
There is no client-accessible delete policy. Archive is reversible.

The private SECURITY DEFINER helpers are narrowly scoped: one returns only whether
`auth.uid()` matches the single private owner row; the insertion trigger validates
identity, serializes per-user submissions, enforces a 10-second cooldown / 20 per
hour across both tables, and makes repeated request IDs no-ops. Search paths are
empty, all object names qualified, and function EXECUTE grants are explicitly
revoked except where needed. No service-role key is used by the feature.

## API and page authorization

- `GET /api/admin/me`: `{ isAdmin: boolean }`, never the configured UUID.
- `POST /api/feedback/bugs` and `/api/feedback/ideas`: session-derived identity,
  field validation, same-origin mutation checks, bounded request body, safe errors.
- `GET /api/admin/feedback/bugs` and `/ideas`: filtered/paginated owner lists.
- `GET /api/admin/feedback/{kind}/{id}`: owner detail and optional signed image.
- `PATCH /api/admin/feedback/{kind}/{id}`: owner status/notes/archive update.
- `/admin/feedback`: server guard before rendering; otherwise `notFound()`.

Every admin request validates the session with Supabase `getUser()`, compares its
UUID to server-only `LIQUID_BOOKSHELF_ADMIN_USER_ID`, and confirms the database
owner RPC. Database queries then use the user's own token, so RLS remains active.
No browser email comparison, user_metadata role, service-role bypass, or client
admin flag grants access. API responses are private/no-store and vary by Cookie.

Feedback is gated by server-only `LIQUID_BOOKSHELF_FEEDBACK_ENABLED=true` and is
always disabled when `VERCEL_ENV=production`. This gate is deliberately retained
for this Preview-only implementation; production enablement is a later task.

## Screenshot handling

The browser explicitly chooses an optional attachment. The server checks extension,
declared MIME, byte signature, and actual image decoding. Sharp (already patched
at 0.35.4, now declared directly because this feature uses it) re-encodes images,
strips EXIF/location metadata, limits decoded pixels, and bounds dimensions.
The 3 MB limit fits below Vercel's function request limit including multipart data.

Storage paths: `feedback` bucket, `{userId}/bugs/{reportId}/{randomId}.{ext}`.
Only the authenticated user can upload into their prefix. Owner-only SELECT is
required to create a 60-second signed URL; it is never persisted in a table.
Restrictive Storage policies prevent unrelated permissive policies from granting
access to this bucket. Neither overwrite nor client delete is permitted.

Storage and Postgres are separate transactions. An interrupted/failed submission
or an idempotent replay with an attachment can leave a private unreferenced object.
There is no automatic destructive cleanup; owner maintenance can remove confirmed
orphans later. The API never publishes these images or uses a privileged token.

## UI

Authenticated Settings: Report a Bug, Suggest Something. Owner additionally sees
Admin Page only after a successful boolean authorization check, tied to the current
user ID so it cannot flash on a different account. Both forms are shared native-dialog modals over the current library; opening, closing,
submitting and canceling leave the URL and browser history unchanged. Normal
`/feedback/bug` and `/feedback/idea` pages have been removed. `/admin/feedback`
remains the private route. Dismissal uses the existing interaction guard and the
browser top layer to avoid click-through. Dirty drafts require discard confirmation.

Bug form: title, what happened, expected behavior, reproduction steps, screenshot.
Idea form: title, description, benefit, optional category (Library/Search/Social/
Design/Account/Other). Submit locks synchronously and disables the form while busy;
retries reuse an idempotency key. On a successful API response the modal closes and the existing app toast shows
"Bug captured 🐛 We'll try not to let it escape." / "Idea added to the box 💡".
Errors leave fields and attachments intact; retries reuse the same request ID.

Control Room: Bug Box / Idea Box with inbox counts, 30-row pagination, status and
submitter/title search, newest/oldest sorting, idea category filter, archive view,
private notes and native modal details. Archive requires confirmation; restore is
one action. No destructive delete. The existing System/Light/Dark theme applies.

Bug statuses: new, investigating, fixing, need_info, fixed, duplicate, wont_fix.
Idea statuses: new, considering, planned, building, shipped, maybe_later, not_planned.

My Feedback is deferred. No search, cover persistence, OAuth linking, release or
unrelated roadmap changes are included.

## Required manual Preview setup — never use Production

1. Provision/select a separate non-Production Supabase project. The existing
   `Bookshelf 2` project has no development branches and was left untouched.
2. Restore the application's schema into that Preview project (schema only, no
   real user data), then apply the exact feedback migration above using that
   project's SQL Editor. The migration does not change unrelated tables/policies.
3. Create/sign in two test accounts in Preview: your owner and a normal user.
   Copy the owner's UUID from that Preview project's Authentication → Users.
4. In the Preview project's SQL Editor, replace the placeholder and run:

   ```sql
   insert into feedback_private.owner(singleton,user_id)
   values (true,'<PREVIEW_OWNER_AUTH_UUID>'::uuid)
   on conflict (singleton) do update set user_id=excluded.user_id;
   ```

5. Configure only this Vercel Preview branch's environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`: the separate Preview project's URL.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: its publishable key.
   - `LIQUID_BOOKSHELF_ADMIN_USER_ID`: the same Preview owner UUID, server-only.
   - `LIQUID_BOOKSHELF_FEEDBACK_ENABLED`: `true` after steps 1–4.
   Do not prefix either LIQUID_BOOKSHELF variable with NEXT_PUBLIC_. Do not alter
   Production environment variables. No service-role key is required for feedback.
6. Redeploy this feature branch as Preview only. Sign in using the test accounts.
   If either UUID/configuration check fails, Admin Page stays hidden and returns 404.

## Verification and limits

Run `node --test scripts/*.test.mjs`, `pnpm run lint`, `pnpm run build`, and
`SEARCH_BENCHMARK_ORIGIN=http://127.0.0.1:3002 pnpm run test:search` against dev.

`feedback-rls.test.mjs` runs the real migration in embedded PostgreSQL (PGlite),
including privileges, INSERT impersonation, notes privacy, unauthorized updates,
owner updates, cooldown/idempotency and Storage RLS. This is not a hosted Supabase
Storage integration test. `feedback.test.mjs` tests HTTP handlers with session/DB
fixtures, validation, image decoding/metadata removal and source-level UI guards.

Local synthetic browser checks cover both forms' success states, normal vs owner
Settings visibility, control-room detail/status/notes interactions, phone sizing,
and light/dark styling. The synthetic fixture is removed before deployment.
Real unauthenticated local requests return 404 for the admin page/list/detail and
`{isAdmin:false}` for /api/admin/me. Existing regression and live search tests pass.

Hosted two-account RLS/Storage flows and physical iPad interaction testing remain
pending separate Preview database setup. Do not confuse synthetic/local coverage
with completed live account verification.

## Manual acceptance test after Preview setup

Normal user:
1. Settings has Report a Bug / Suggest Something, but no Admin Page.
2. Submit a bug with an image, then a suggestion (allow 10 seconds between them).
3. Visit /admin/feedback: generic 404, no data/counts.
4. Try admin GET/PATCH requests: 404; direct feedback SELECT returns zero rows;
   direct status UPDATE cannot modify a row; other-user screenshot access fails.

Owner:
1. Settings shows Admin Page; both boxes show the new submissions.
2. Open a bug, check metadata and private image, change status, save a private note.
3. Update an idea; test category/status/search/sort; archive and restore an item.
4. Normal user still cannot read notes or access the owner's endpoints/images.
5. Check phone/iPad scrolling, caret/selection and existing menu/Edit dismissal.

No merge, production deploy, migration to Production, release tag or roadmap
completion should happen until a separate approval/release task.

## Feedback UX v2 verification and remaining setup

The hosted failure is configuration, not a simulated success: the enable flag is
unset/false, feedback tables and the private owner table are absent in the only
hosted project, and the feedback bucket has not been provisioned. No separate
Preview project/branch exists. These were confirmed using read-only schema checks.
No migration or Storage change was applied during this pass. The server reports
configuration unavailability clearly and logs bounded status/stage/error codes,
without tokens, SQL errors, stack traces or submitted form content.

The exact migration above is additive: it creates only feedback tables, private
owner/helper objects, feedback triggers/grants/RLS and the private feedback bucket
with policies scoped to that bucket. It does not update books, profiles or auth
user records. Owner auth identities are referenced, not edited.

Before real hosted tests, approve a database destination and apply the feedback
migration to that approved environment, configure the owner UUID in both locations,
and enable the flag for this Preview branch after verifying its Supabase URL/key
point to that environment. Existing Production data and Storage remain untouched.
The Preview-only production gate is retained. Missing migration alone is not the
whole blocker: the enable flag and owner setup must also be completed.

Repeatable component browser checks:

1. Set FEEDBACK_BROWSER_CLI to the installed agent-browser executable.
2. Run node scripts/feedback-modal.browser.mjs from this repository.

This isolated harness temporarily swaps the local home page, starts a dedicated
localhost server and restores the original page in a finally block. It uses the
actual shared forms/menu and mobile toolbar styles, with explicitly mocked API
responses for success/error tests. It does not prove hosted writes. It covers
pathname preservation, 390/393/430/tablet widths, touch target dimensions, retry,
discard confirmation, double-submit prevention and outside dismissal. Do not run
it against a hosted URL. No runtime fixture is included in deployments.

The supplied request did not include the referenced iPhone screenshot. CSS fixes
address measurable mismatches: mixed toolbar control heights, undersized touch
targets, and shrinkable inline SVGs. Physical Safari, on-screen keyboard behavior
and visual comparison to the missing screenshot remain manual acceptance checks.

Final UX v2 checks: 74 deterministic tests, 31 isolated component browser checks,
44 live search cases, lint and build passed; dependency audit: zero vulnerabilities.
Browser checks include phone widths, 820-pixel tablet and 844×390 landscape;
pathname/history and scroll restoration are checked. Real unauthenticated admin
page/list/detail/update requests return 404 and /api/admin/me returns false.
Normal feedback routes return 404 after removal.
