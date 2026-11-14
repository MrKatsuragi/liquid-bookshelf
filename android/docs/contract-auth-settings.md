# Contract: authentication, account bootstrap, Settings, languages

Source of truth: web app v4.0.3 (`lib/release.js`). `B` = `components/bookshelf-app.js`. All paths relative to repo root.
Supabase client (browser): `@supabase/ssr` `createBrowserClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)` (`lib/supabase/browser.js:12-19`). Android uses the same URL + publishable (anon) key, supabase-kt equivalents. Every authenticated table call goes through RLS as the signed-in user; no service key on the client.

`protectedRequest(op, ctx)` (B:1188) wraps each call in `withAuthRetry` (`lib/supabase/session-recovery.js:87`): run op; if the error is an auth/session error (JWT expired etc.), `getSession`, refresh session once, retry; if refresh fails -> auth recovery failure (user gets `sessionExpired`, or `deviceClockIncorrect` when clock skew is detected, B:755). Android should implement the same "refresh once then retry" on 401/JWT errors.

---
## 1. Sign in

### 1.1 Screen (signed-out, mode `signin`) — B:3817-3846
- Top-right: language dropdown (see section 6.3). Heading `welcomeBack` = "Welcome back"; subtitle `privateLibraryDescription` = "Keep track of the books you own, borrow, lend, read, and organize."; left copy `privateLibraryCopy` = "Your private library, everywhere."
- Button "Continue with Google" (`continueWithGoogle`), divider "or".
- Field 1: label "Username or Email" (`usernameOrEmail`, text, autocomplete username, no auto-capitalise, `enterKeyHint=next`).
- Field 2: label "Password" with eye toggle (show/hide, labels "Show password"/"Hide password"), Caps Lock warning "Caps Lock is on." (`capsLockOn`), `enterKeyHint=go`.
- Link "Forgot password?" (`forgotPassword`) -> mode `forgot`; pre-fills reset email with the identifier if it contains `@` (B:3843).
- Error line (role alert) `loginError`.
- Submit button: label "Sign In"; while submitting "Signing in…" + spinner; while auth not yet initialised "Getting ready…" and disabled (`signIn`, `signingIn`, `preparingSignIn`).
- Footer: "Don't have an account?" + button "Create Account" (-> signup mode). Switching modes carries the typed value: signin->signup: if identifier has no `@` it becomes the username field and clears email; signup->signin: if email empty and username typed, username goes into the identifier box (B:3853-3871).

### 1.2 Enter-key behaviour (regression-tested, see CLAUDE.md "Auth regressions")
- In the identifier field, Enter with an **empty password** => do NOT submit, no request, clear error, focus the Password field (B:3824).
- Otherwise Enter submits the form once. A pending flag (`signInPendingRef`) blocks double submits (B:1426).

### 1.3 Submit logic — `signIn()` B:1424-1473
1. Read identifier (trimmed) and password (not trimmed). If identifier empty -> error "Enter your username or email." (`enterUsernameOrEmail`) and focus identifier; else if password empty -> "Enter your password." (`enterPassword`) and focus password. No request.
2. Branch on identifier shape: regex `^[^\s@]+@[^\s@]+\.[^\s@]+$` => **email login**; anything else => **username login**.
3. Email login: `supabase.auth.signInWithPassword({ email: identifier, password })` (note: email is NOT lower-cased client-side).
4. Username login: `POST /api/auth/username-login` (section 1.4), 20 s timeout (`AbortSignal.timeout(20000)`). On HTTP 200 with `result.session` -> `supabase.auth.setSession(result.session)` (the JSON `session` is the full Supabase session object: `access_token`, `refresh_token`, `expires_in`, `token_type`, `user`, ...). Otherwise synthesize an error: status 401 -> "Wrong username, email or password."; every other non-ok status mapped to 503 -> "Can't sign in right now. Try again."; 429 kept as 429.
5. Error mapping (B:1460-1463): `status===429` -> `loginTooMany` "Too many tries. Wait a few minutes, then try again."; `status>=500` or `name==='AuthRetryableFetchError'` or `status===0` -> `loginUnavailable` "Can't sign in right now. Try again."; anything else -> `loginWrong` "Wrong username, email or password.". A thrown exception (network/timeouts) -> `loginUnavailable`.
6. Success: toast `signedIn` "Signed in." (success). The app then runs "session settle" (section 2.1).
- Credential-session proof: after a password sign-in the returned user object is held in memory for 5 s (`lib/auth/credential-session.js`, `matchesCredentialSession`) so the following `SIGNED_IN` event does not need an extra `getUser()` round trip. Restored sessions (app start, token refresh) are validated with `auth.getUser()`.

### 1.4 `POST /api/auth/username-login` — `app/api/auth/username-login/route.js`, `lib/server/username-auth.js`
Request: `Content-Type: application/json`, body `{ "username": string, "password": string }`.
Server steps:
- Rate limit per IP: 10 requests/min (every request counts). Per username (lower-cased, trimmed, max 64 chars): 8 **wrong** passwords / 15 min; correct password resets that counter. Exceeded -> `429 {"error":"Too many sign-in attempts. Please wait a few minutes and try again."}` + `Retry-After` header (seconds).
- Body not JSON -> `401 {"error":"Username/email or password is incorrect."}`.
- `isValidUsername(username)` (trim+lowercase, length 3..32, regex `^[\p{L}\p{N}_.-]+$` with unicode flag) and non-empty password string, else 401 same generic error.
- Resolve: service-role RPC `resolve_username_user_id(input_username text)` -> uuid (case-insensitive match `lower(btrim(username))` on `profiles`; EXECUTE granted only to service_role; migration `20260814101000_enforce_username_signup_conflicts.sql`). Unknown username -> 401 generic.
- Look up the user's email via `auth.admin.getUserById(userId)`, then `signInWithPassword({email, password})` with the publishable key, no persistence.
- Responses: `200 {"session": {<Supabase session>}}`; `401 {"error":"Username/email or password is incorrect."}` (unknown user or wrong password); `503 {"error":"Couldn't sign you in right now. Please try again."}` (missing server key, resolver error, 5xx from Auth, network error); `429` above.
- Needs server env `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` (`resolveSupabaseServerSecret`).
- Android: call this endpoint with the site origin (https://www.liquidbookshelf.com), then feed `session.access_token`/`refresh_token` to the Supabase client's session import (`setSession` equivalent). Client never sees the email.

---
## 2. Session lifecycle / bootstrap

### 2.1 Auth init — B:628-776
- On mount: `auth.onAuthStateChange` subscription + `resolveInitialAuthSession()` (B:1744): `getSession()`; if there is a stored session, `getUser()` (with retry) to validate it. If validation hard-fails and refresh fails => treat as expired: signed-out UI + toast "Your session expired. Please sign in again." (`sessionExpired`) (or "Your device's date or time is wrong. Fix it and try again." when clock skew).
- Events: `INITIAL_SESSION` (no session -> signed-out state, `authReady=true`); `SIGNED_IN` (if not matching the 5 s credential proof -> `getUser()` to validate; failure => signed-out and error "Wrong username, email or password." / "Can't sign in right now. Try again."); `TOKEN_REFRESHED`/`USER_UPDATED`/repeat `SIGNED_IN` for the same user are *passive* (only swap the session object, no reload; `lib/auth/session-events.js`); `SIGNED_OUT` -> full reset; `PASSWORD_RECOVERY` -> open new-password page.
- On settle: merge `localStorage["liquid-bookshelf:guest"]` prefs into `liquid-bookshelf:<userId>`; `pendingAuthLanguageRef = pre-auth language` (section 6.4); apply theme from `user_metadata` (section 4.2); `sanitizeAuthMetadata` (see 2.3); then `loadUserProfile` runs (effect B:828-838) once `authReady`.
- A user switch (different user id) wipes all in-memory/cached per-user data (`resetAuthenticatedDataForUserChange` B:1711).

### 2.2 Hydration gate — `lib/auth/hydration.js`
`getHydrationState`: `profile-error` if profile load error; `books-error` if book error after load; `loading` until authReady && profileReady && booksLoaded; else `ready`. Overlays below only appear when state is `ready`.

### 2.3 `user_metadata` keys the app reads/writes (Supabase Auth user metadata)
| key | set by | meaning |
|---|---|---|
| `username` | sign-up options.data; username setup prompt (when legal pending) | fallback username when profile row missing |
| `profileAvatarId` (also reads `profile_avatar_id`) | sign-up options.data | default avatar id chosen at sign-up |
| `themePreference` (also reads `theme_preference`) | sign-up; Settings theme switch | `light`/`dark`/`system` |
| `appLanguage` | sign-up | informational copy of language at sign-up (profile row is the source of truth) |
| `legal_version`, `legal_accepted_at` | sign-up; Terms prompt; username-setup prompt | acceptance of Terms/Privacy (`LEGAL_VERSION='2026-11-05'`, `lib/legal.js`) |
| `profileImage`, `profile_image`, `avatarData`, `avatar_data` | legacy | actively nulled out |
- Sanitising (B:1523-1556, 872-882, 2254-2262): any string metadata value that starts with `data:image/`, contains `;base64,`, is >2048 chars, or whose key matches `/(profile_?image|image|avatar|photo|picture|pfp)/i` and is >256 chars is set to `null` via `auth.updateUser({data:{<key>:null}})`; `profileImage`/`profile_image` are nulled whenever present. Also after every profile save: `updateUser({data:{profileImage:null,profile_image:null,avatarData:null,avatar_data:null}})`.
- `app_metadata.tester === true` shows Tester tools (section 5.2). Not settable by the client.

### 2.4 Pending-setup overlays (after profile load, state `ready`, not embedded) — B:3232-3235, 4353-4369
- `legalPending` = `user_metadata.legal_version !== '2026-11-05'`.
- `usernamePending` = profile loaded and `username.trim()` empty (Google sign-ups).
- If `usernamePending`: Username setup dialog (4.1) — includes the Terms checkbox when `legalPending` too. Else if `legalPending`: Terms dialog: title "Terms and Privacy"; body "We’ve added Terms of Service and a Privacy Policy. Please read and accept them to keep using Liquid Bookshelf."; links Terms of Service (`/terms`), Privacy Policy (`/privacy`); buttons "Sign Out" (ghost; `auth.signOut()`) and "I accept" -> `auth.updateUser({data:{legal_version:'2026-11-05', legal_accepted_at:<ISO now>}})`; error -> toast via friendly error (section 8). Order of precedence afterwards: What's New splash and welcome tour wait until `accountSetupPending` is false (B:3469-3484).

### 2.5 Username setup dialog — `UsernameSetupPrompt` B:4585-4648
Title "Choose your username" (`usernameSetupTitle`); body "Friends find you by your username. Pick it now; you can change it later in your profile." (`usernameSetupBody`). Field "Username" with live availability icon (4.3). Checkbox row if legal pending: "I agree to the [Terms of Service] and the [Privacy Policy]." (`legalAgreePrefix`/`legalAnd`/`legalAgreeSuffix`; links to `/terms`, `/privacy`). Buttons: "Sign Out", "Continue".
Save steps: (a) `!isValidUsernameValue` -> error "Use 3–32 letters, numbers, dots, dashes, or underscores."; (b) status `taken` -> "That username is already taken."; (c) legal pending && unchecked -> "Please accept the Terms and Privacy Policy."; (d) `profiles.upsert({ user_id, username }).select('username').single()`; error code `23505` or message matching `/profiles_username_ci_key|duplicate|unique/i` => "That username is already taken." (+ status taken), other => friendly error; (e) if legal pending: `auth.updateUser({data:{username, legal_version, legal_accepted_at}})`; (f) done: app sets username state and replaces session user.

---
## 3. Sign up

### 3.1 Screen (mode `signup`) — B:3747-3798
Heading "Create your library" (`createLibrary`). "Continue with Google", divider "or". One form, `noValidate`:
1. "Username" (`username`) with inline availability icon (green check "Username is available." / red cross "That username is already taken." or "Use 3–32 letters, numbers, dots, dashes, or underscores.").
2. "Email" (`email`, type email).
3. "Password" (eye toggle).
4. "Confirm Password" (own eye toggle).
5. Checkbox: "I agree to the Terms of Service and the Privacy Policy." (links open `/terms` and `/privacy`).
6. Button "Create Account" (busy spinner; disabled while `signupBusy`).
Footer: "Already have an account?" + "Sign In". After first press of Create Account (`signupTried`) invalid fields are outlined: username (invalid format or taken), email (not `^\S+@\S+\.\S+$`), password empty, confirm empty/mismatch, legal unchecked (B:3273-3279).

### 3.2 Username rules (client and server identical)
`trim().toLowerCase()`; length 3..32; regex `^[\p{L}\p{N}_.-]+$` (unicode letters/digits, `_`, `.`, `-`; no spaces). Uniqueness is case-insensitive on `lower(btrim(username))` (unique partial index `profiles_username_ci_key`, `20260814100000_...sql`; ignores null/empty). The username is stored as typed (trimmed, original case) — signup sends `username.trim()`; availability/lookup is case-insensitive. Profile pages use `isProfileHandle`: `^[^/\\?#%\u0000-\u001f]{1,32}$`; link is `/u/<encodeURIComponent(username)>` (`lib/profile/view.js:9-11`).

### 3.3 Availability check — `POST /api/auth/username-availability` (`app/api/auth/username-availability/route.js`)
Request `{ "username": string }`. Client debounces 350 ms, aborts superseded requests; only called when the client-side format check passes (B:559-595).
Responses: `200 {"available":true}` / `200 {"available":false}` (taken); `200 {"available":false,"invalid":true}` (fails server format check); `400 {"available":false}` (bad JSON); `429 {"available":false,"rateLimited":true}` + `Retry-After` (30 requests/min/IP); `503 {"available":false,"unavailable":true}` (no server key / RPC error). Server uses the same `resolve_username_user_id` RPC (taken = a user id returned).
Client status mapping: `available` -> 'available'; `invalid` -> 'invalid'; `unavailable` flag or non-2xx -> 'unavailable' ("Couldn't check the username. Try again." `usernameAvailabilityUnavailable`); else 'taken'. Fetch exceptions (not abort) -> 'unavailable'. Also used in Account Settings username change (6.2.x) and username setup. Status 'checking' / 'idle' show no icon.

### 3.4 Submit — `signUp()` B:1559-1611, `checkSignupIdentity()` B:1614-1654
Sequence (toast = transient notice, warning/error 3.6 s, info/success 1.5 s; B:884-891):
1. `checkSignupIdentity`: empty username -> toast "Choose a username."; invalid format -> "Use 3–32 letters, numbers, dots, dashes, or underscores."; email not `^\S+@\S+\.\S+$` (trimmed) -> "Enter a valid email address."; if availability status isn't already 'available' re-check via the API: non-ok/unavailable -> "Couldn't check the username. Try again."; taken -> "That username is already taken.".
2. empty password (or no client) -> "Enter your email and password to create your account."; unchecked legal -> "Please accept the Terms and Privacy Policy."; `password !== confirmPassword` -> "Passwords do not match.". **No client-side minimum password length at sign-up** (the 8-char rule exists only in reset/change flows: "Password must be at least 8 characters."); whatever Supabase Auth enforces will come back as the generic `signupFailed` (project password policy: unclear, not in repo).
3. `supabase.auth.signUp({ email, password, options: { emailRedirectTo: "<origin>/auth/confirm", data: { username: <trimmed>, profileAvatarId: <random of male-1..4,female-1..4>, themePreference: <current theme pref>, appLanguage: <current UI language en|tr|de>, legal_version: "2026-11-05", legal_accepted_at: <ISO now> } } })`. `email` is passed as typed (not lower-cased/trimmed in the call; only the regex check trims). For Android use `emailRedirectTo` pointing at the site's `/auth/confirm` (opens in browser; see 3.5).
4. Error handling: message matching `/duplicate|unique|profiles_username_ci_key|already exists/i` -> "That username is already taken." (and status taken); any other error -> "Couldn't create the account. Try again.".
5. If `data.user` exists but `data.user.identities` is empty (email already registered, Supabase returns no error to avoid enumeration) -> warning toast 10 s: "This email already has an account (maybe through Google). Sign in, or use Forgot password? to set a password.".
6. Else success toast: "Account created. Check your email to confirm your Liquid Bookshelf account." The user stays on the sign-up screen until they confirm by email and sign in (email confirmation is required by the project: unclear from code, but confirmation email/`/auth/confirm` flow exists).
- Database side: trigger function `public.handle_new_user()` (SECURITY DEFINER; latest def `20260814101000_...sql`) inserts `profiles(user_id, username := nullif(btrim(raw_user_meta_data->>'username'),''), profile_avatar_id := nullif(btrim(coalesce(raw_user_meta_data->>'profileAvatarId', raw_user_meta_data->>'profile_avatar_id')),''), onboarding_completed_at := null, last_seen_release := '2.0.0') ON CONFLICT (user_id) DO NOTHING`; a `unique_violation` on username aborts the sign-up (this is where the duplicate-username error comes from); other errors only raise a warning. The `CREATE TRIGGER ... ON auth.users` statement is NOT in `supabase/migrations` (unclear where it lives; hosted DB presumably has it). Note `last_seen_release='2.0.0'` is set by the trigger, so new accounts see What's New once (2.5) unless the client-side create path below ran first.

### 3.5 Email confirmation / links — `GET /auth/confirm` (`app/auth/confirm/route.js`)
Web-only landing for Supabase email links (sign-up confirmation, email change, recovery). Params: `token_hash` or `code`, `type` (`email|recovery|invite|email_change|magiclink|signup`; `signup` normalised to `email`; missing -> `email`; unknown -> invalid), optional `error_description`/`error`. Verifies with `auth.verifyOtp({token_hash,type})` or `auth.exchangeCodeForSession(code)` and writes session cookies. Recovery (type `recovery`, or access token `amr` contains `recovery`) -> redirect to `/?reset-password=1`; otherwise HTML "Email confirmed" page that redirects to the app after 3 s. Errors: HTTP 400 HTML pages ("Confirmation failed", "Invalid confirmation link", "Confirmation link expired"). Email template: `supabase/email-templates/confirmation.html`. Android: confirmation and reset links open in the browser; optional later work is to add an app link and call `verifyOtp` natively.

### 3.6 OAuth (Google) — start only
- Button "Continue with Google" (also on sign-up). `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: "<origin>/auth/callback?next=/", scopes: 'openid email profile' } })` (B:1479-1489). Error starting -> toast "Could not start sign-in. Please try again.".
- Return: `GET /auth/callback?code=...&next=/` (`app/auth/callback/route.js`) exchanges the PKCE `code` with `exchangeCodeForSession`, sets cookies, redirects to `next` (only same-origin paths accepted; else `/`). On provider error or exchange failure redirects with `?auth_error=oauth_failed`; the app shows toast "Sign-in didn't finish. Try again." and strips the param (B:552-557).
- Android: use Supabase's OAuth flow with a deep-link redirect (the web redirect URL is not usable in-app); the provider stays "google" with scopes `openid email profile`. Leave on the standard Supabase flow per product decision (CLAUDE.md).
- Google users have no `username` metadata/profile username -> they hit the Username setup dialog (2.5). The profile row is created by the trigger (username null) or by the client create path (4.1).
- Linking from Account Settings: `auth.linkIdentity({provider:'google', options:{redirectTo:"<origin>/auth/callback?next=/", scopes:'openid email profile'}})`; failure with `error.code==='identity_already_exists'` or message `/already|linked|identity/i` -> toast "This Google account is already connected to another Liquid Bookshelf account."; other -> "Couldn't connect this account. Try again.". Unlink: `auth.unlinkIdentity(identity)` where identity is from `auth.getUserIdentities()` (loaded when session user changes, B:597-612); if only one identity -> toast (warning) "Keep another sign-in method connected before disconnecting this one."; error -> "Could not disconnect this account."; success -> "Google account disconnected." (B:1491-1521).

---
## 4. Forgot password / reset

### 4.1 Request link — mode `forgot`, B:3799-3816, `requestPasswordReset` B:535-550
Heading "Reset your password" (`resetPasswordTitle`). Hint "Enter your account's email. We'll send you a link to choose a new password." Field "Email" (autofocus). Button "Send reset link" (busy spinner); "Back to sign in" with chevron.
- Validate `^[^\s@]+@[^\s@]+\.[^\s@]+$` on `email.trim().toLowerCase()` else error "Enter the email address of your account." (shown in the error line).
- `supabase.auth.resetPasswordForEmail(address, { redirectTo: "<origin>/auth/confirm" })`.
- Error handling: ignore errors with status 400 or 404 (treated as success so accounts can't be probed); status 429 -> "Too many reset emails. Wait a while, then try again."; other errors -> friendly-error text (section 8). Success state: text "If an account uses this email, a reset link is on its way. Open it in this browser to choose a new password. Check your spam folder if you don't see it." + button "Back to sign in".
- Note: the link lands on the web `/auth/confirm` which sets the session cookie in the browser ("Open it in this browser"). For Android the recovery flow needs a deep link; not defined in the web code (unclear/new work). The web alternatively handles a link landing directly on the app via `PASSWORD_RECOVERY` auth event (B:694).

### 4.2 New-password page — `RecoveryPage` B:6722-6772, gating B:3682-3710
Shown instead of the whole app while `session` exists and (`?reset-password=1` seen, or `PASSWORD_RECOVERY` event, or access token has `amr` method `recovery`; `isRecoverySession` B:6709). Heading "Choose a new password"; hint "Choose a new password with at least 8 characters. You will sign in with it afterwards."; fields "New Password", "Confirm Password" (each with eye); button "Save new password" ("Saving..."); "Back to sign in".
- Validation: length < 8 -> "Password must be at least 8 characters."; mismatch -> "Passwords do not match.".
- Save: `auth.updateUser({ password })`; error -> friendly error text; else clear flag, `auth.signOut({ scope: 'global' })` (all devices), switch to sign-in mode, toast "Your password was changed. Sign in with your new password.".
- "Back to sign in" (cancel): `signOut()` local, back to sign-in mode. A recovery session may ONLY be used to pick a new password.

---
## 5. Sign out
- `signOut(scope='local')` B:2563-2578: `supabase.auth.signOut()` (or `{scope:'global'}` after password reset). Error -> friendly toast, abort. Success: close menus/modals, `resetSignedOutState()` (clears books/tags/categories, cache, profile state, onboarding/release state, tours, notices, sets UI language back to the pre-auth language or `en`, clears sign-in fields, sign-in mode), `session=null`; if path != `/` navigate to `/`.
- Triggers: Settings -> "Sign Out" row shows confirm dialog: title "Are you sure you want to sign out?", confirm button "Sign Out" (danger), plus cancel (B:3609-3617, `confirmSignOut`/`yesSignOut`). Legal prompt / username prompt have their own "Sign Out" buttons (no confirm). Profile-page menu signs out immediately (`components/profile-account-menu.js:61`) then `location.assign('/')`.
- Local data to drop on sign-out: per-user IndexedDB library/image cache is disposed (not deleted from disk by `resetSignedOutState`; `localCacheRef.dispose`).

---
## 6. Profile bootstrap and `profiles` table

### 6.1 Columns (all from migrations in `supabase/migrations/`)
`user_id uuid` (PK, = auth user id) · `username text` (nullable; case-insensitive unique) · `avatar_path text` · `profile_avatar_id text` · `app_language text not null default 'en'` check in (`en`,`tr`,`de`) · `onboarding_completed_at timestamptz` · `last_seen_release text` · `onboarding_completed boolean not null default false` (legacy, unused by client) · `country_code text` check `^[A-Z]{2}$` · `country_initialized_at timestamptz` · `language_initialized_at timestamptz` · `seen_tours text[] not null default '{}'` · `bio text not null default ''` (<=280) · `favorite_book_ids uuid[] not null default '{}'` (<=8) · `profile_public boolean not null default false` · `banner_path text not null default ''` (empty or begins `<user_id>/`) · `created_at`. The base `create table profiles` + RLS policies are not in `supabase/migrations` (unclear); migration comments state "owner-only RLS policies on profiles" (`20261105043000_profile_seen_tours.sql`). Treat client access as: owner can select/insert/update own row (`user_id = auth.uid()`). `bio`, `favorite_book_ids`, `profile_public`, `banner_path` are used by the profile editor (`components/reader-profile-editor.js:130-137`, out of scope here).
Select-column constants (`lib/profile-persistence.js`): core = `username, avatar_path, profile_avatar_id, app_language, onboarding_completed_at, last_seen_release`; basic = `username, avatar_path, profile_avatar_id`; country = `country_code, country_initialized_at, language_initialized_at`.

### 6.2 Profile load on sign-in — `loadUserProfile(user)` B:1952-2122
1. Fallbacks: `fallbackUsername = user.user_metadata.username || ''`; `fallbackAvatarId = user_metadata.profileAvatarId || profile_avatar_id || <random default avatar>`; `initialLastSeenRelease = (user.created_at >= 2026-08-11T00:00:00.000Z) ? CURRENT_RELEASE_ID ('4.0.0') : null`.
2. Optional fast path: a localStorage snapshot `liquid-bookshelf:profile:<userId>` (JSON `{username, app_language, onboarding_completed_at, last_seen_release, avatar_path, profile_avatar_id, country_code}`) is applied immediately if it has `onboarding_completed_at` (accounts past onboarding only) and no pending pre-auth language. Rewritten after every successful load.
3. In parallel: `profiles.select('country_code, country_initialized_at, language_initialized_at').eq('user_id', userId).maybeSingle()` and the core select `profiles.select('username, avatar_path, profile_avatar_id, app_language, onboarding_completed_at, last_seen_release').eq('user_id', userId).maybeSingle()`.
4. If the core select fails with an error text mentioning `app_language`, `onboarding_completed_at` or `last_seen_release` (older schema) -> retry with basic select. Android can skip these old-schema fallbacks; the hosted DB has all columns (migrations applied).
5. Other error (code != `PGRST116`): if profile already visible -> warn toast "Couldn't update your profile. It'll retry." (unless auth error); else profile error state: "Your session expired. Please sign in again." for auth errors, otherwise "Couldn't load your profile. Refresh to try again.".
6. **Create profile if missing** (`shouldCreateProfile`: query done, no error, no row — `lib/auth/hydration.js:1`): `profiles.upsert({ user_id, username: fallbackUsername, profile_avatar_id: fallbackAvatarId, avatar_path: null, app_language: 'en', onboarding_completed_at: null, last_seen_release: initialLastSeenRelease }).select('<core columns>').single()` (default conflict target = PK `user_id`). Failure -> profile error ("Couldn't load your profile. Refresh to try again."). (Normally the DB trigger already created the row at sign-up; this covers accounts without one.)
7. Country columns merge: `country_code` (normalised via `normalizeCountryCode`, empty if invalid), `country_initialized_at`, `language_initialized_at` into state. Missing-column errors (code `42703`/`PGRST204` mentioning those columns) disable country features for the session; other errors block auto-detect for this user to avoid overwriting.
8. Apply (`applyProfileFields` B:1941): `username = profile.username || fallbackUsername`; `appLanguage = pendingPreAuthLanguage || normalize(profile.app_language || 'en')`; `onboardingCompleted = onboardingDone(profile.onboarding_completed_at)`; `lastSeenRelease = profile.last_seen_release || ''`; avatar: if `avatar_path` -> custom (avatar id cleared) else `profile_avatar_id || fallbackAvatarId`.
9. Pre-auth language sync (B:2098-2110): if a pre-auth language was chosen on the sign-in page and differs from `profile.app_language`, `profiles.upsert({ user_id, app_language: pendingLanguage })`; then remove `localStorage["liquid_bookshelf_language"]`. Error (non-column) -> warn toast "Couldn't update your profile. It'll retry.".
10. Avatar image: if `avatar_path`, resolve signed URL (section 7.3), else no image.
- A new account's profile is therefore: username from sign-up metadata, random default avatar, `app_language` 'en' (then overwritten by pre-auth language sync), no `onboarding_completed_at`.

### 6.3 Other profile writes (all `upsert` on `user_id` unless noted; always `protectedRequest`)
| action | call | where |
|---|---|---|
| Quick language change (Settings) | `profiles.upsert({ user_id, username, avatar_path: profileAvatarPath||null, profile_avatar_id: profileAvatarPath ? null : profileAvatarId, app_language })` then `language_initialized_at` marker (next row). Error text containing `app_language` -> "Language preference could not be synced yet."; other -> friendly error toast. | B:1852-1877 |
| Mark language chosen | if `language_initialized_at` is empty: `profiles.upsert({ user_id, language_initialized_at: <ISO now> })`; ignore errors | B:1881-1891 |
| Save country | `profiles.upsert({ user_id, country_code: <code>|null, country_initialized_at: <ISO>, [app_language, language_initialized_at when initializeLanguage && no language_initialized_at] })` | B:1899-1932 |
| Save profile (Account settings) | `profiles.upsert({ user_id, username, avatar_path: path||null, profile_avatar_id: path ? null : avatarId, app_language }).select('username, avatar_path, profile_avatar_id, app_language').single()` | B:2197-2210 |
| Release acknowledged | `profiles.upsert({ user_id, last_seen_release: '4.0.0' }).select('last_seen_release').single()` | B:3490-3497 |
| Welcome tour finished/skipped | `profiles.upsert({ user_id, onboarding_completed_at: <ISO> }).select('onboarding_completed_at').single()` | B:3514-3539 |
| Menu tours seen | `profiles.update({ seen_tours: [..] }).eq('user_id', id)` (fire and forget) | B:5904 |
| Seen tours load | `profiles.select('seen_tours').eq('user_id', id).maybeSingle()` | B:5898 |
| Profile-page language menu | `profiles.update({ app_language: code }).eq('user_id', id)` + cookie `liquid-bookshelf-language=<code>; path=/; max-age=31536000; samesite=lax` | `components/profile-account-menu.js:55-60` |
- Duplicate-username on save: Postgres `23505` or message `/profiles_username_ci_key|duplicate|unique/i` -> toast "That username is already taken." (error).
- Note: the upserts omit unchanged columns, relying on PostgREST upsert merging only provided columns (i.e. `INSERT ... ON CONFLICT DO UPDATE SET <provided columns>`), so partial payloads are safe on an existing row.
- Profile-page server render reads `profiles.select('username,profile_avatar_id,avatar_path,app_language').eq('user_id', user.id).maybeSingle()` (`app/(shell)/u/[username]/page.js:26`).

### 6.4 Username change
Edited in Account settings (7.4). Availability via section 3.3 (only checked when the new value differs case-insensitively from the saved one; if unchanged -> idle). Save button disabled unless the changed username status is `available`. Persisted by the "Save profile" upsert above. Invalid -> inline text "Use 3–32 letters, numbers, dots, dashes, or underscores."; service down -> "Couldn't check the username. Try again.". Duplicate on save -> "That username is already taken.". No cooldown/limit exists in code.

---
## 7. Avatar

### 7.1 Model
Either a built-in avatar (`profiles.profile_avatar_id`, `avatar_path` null) or a custom upload (`profiles.avatar_path` set, `profile_avatar_id` null). Built-in ids (`lib/ui/default-avatars.js`): `male-1`, `male-2`, `male-3`, `male-4`, `female-1`, `female-2`, `female-3`, `female-4`; each is an SVG drawn from `{bg, hair, shirt, skin, variant}` (variants short, beard, curly, bald, long, glasses, afro, bob). Accessible labels: "Blonde man avatar", "Dark-haired man avatar", "Dark-skinned man avatar", "Bald man avatar", "Blonde woman avatar", "Brunette woman avatar", "Dark-skinned woman avatar", "Short-haired woman avatar". (Colour table in `lib/ui/default-avatars.js:3-10`; Android may redraw natively or ship assets.) Sign-up assigns a random one. Fallback when neither: first letter of username (uppercased) else email else "B" on a circle.

### 7.2 Storage
Bucket: `avatars` (private). Path convention: `<userId>/avatar-<Date.now()>.webp` (B:2178). Banner (profile editor, out of scope) uses the same bucket, `<userId>/...` with `jpeg`. RLS: owner-only folder policy is implied (`profiles_banner_path_owner` constraint / "existing storage policies") but the storage policies are not in repo migrations (unclear). Upload call: `storage.from('avatars').upload(path, blob, { contentType: 'image/webp', cacheControl: '60', upsert: true })`.

### 7.3 Flow (Account settings -> picture sub-page)
1. User picks a built-in avatar (sets `profile_avatar_id`, clears pending file/`avatar_path`) or "Change Profile Picture" -> file picker (`image/*`) -> "Position your picture" adjuster (circle, 1:1; output WebP, else JPEG, <= ~900 KB, quality steps 0.88/0.8/0.7/0.6/0.5, `components/image-adjuster.js`; EXIF-rotation applied). The adjusted file becomes the pending upload ("Image selected. Save changes to upload it.").
2. Save -> `saveProfileChanges` B:2163-2286: mode `custom_upload` if a pending file exists, else `builtin` if avatar id set, else `existing_custom` (keeps current `avatar_path`).
3. For `custom_upload`: validate MIME is image and one of `image/jpeg|image/png|image/webp` else error "Use a JPEG, PNG, or WebP image." (non-image -> "Choose an image file."); center-crop to a square (`min(w,h)`), scale to 512x512 canvas, encode WebP quality 0.86 (failure -> "The image could not be compressed."/"The image could not be prepared."); upload (above). Upload failure -> toast "Picture didn't upload. Your old one stays." (or friendly mapping: offline/too big etc.), abort.
4. Then the profile upsert (6.3). On failure after an upload: remove the just-uploaded object (`storage.from('avatars').remove([newPath])`).
5. On success: signed URL for the new path; if it fails -> warning "Picture saved. Refresh if you don't see it."; **delete the previous custom file** if `previousAvatarPath && previousAvatarPath !== data.avatar_path` via `storage.from('avatars').remove([previousPath])` (also when switching to a built-in avatar, which removes the old file). Then clean legacy auth metadata and toast "Profile saved.".
6. "Remove" has no separate control: selecting a built-in avatar and saving is the removal (sets `avatar_path` null, deletes the file).
- Signed URL: `storage.from('avatars').createSignedUrl(path, 3600)` (1 h), cached per user/bucket/path in memory and in the IndexedDB image cache (`cache.resolveImage('avatars', path, 'path-v1', ...)`). Error: auth errors silently ''; others toast "Couldn't load your picture.". Other users' avatars are served through `/api/profile/image?owner=<uuid>&kind=avatar&v=<md5 of path>` (social; see other contract docs).
- Server-side `lib/server/community-avatars.js` also does `createSignedUrl(path, 3600)` with service role for lists of users (not needed on client).

---
## 8. Friendly error mapping — `lib/ui/friendly-error.js`
`friendlyErrorKey(error, fallback='errorGeneric')` precedence: offline (navigator offline, status 0 with fetch/network text, "failed to fetch"/"networkerror"/"load failed") -> `errorOffline` "You're offline. Try again."; status 429 or /rate limit|too many/ -> `errorBusy` "Too many tries. Wait a moment."; status 401 or /jwt|session|not authenticated|refresh token/ -> `errorSignedOut` "Please sign in again."; status 403 or /row-level security|permission denied|not allowed|42501/ -> `errorNotAllowed` "You can't do that."; /storage|quota|payload too large|413/ or status 413 -> `errorTooBig` "That file is too big."; else fallback `errorGeneric` "Something went wrong. Try again.". Raw backend messages are never shown.

---
## 9. Settings / account menu

Web has the same rows in two shells: `AccountMenu variant="menu"` (desktop popover, B:4762-4908) and `variant="page"` (Settings page: full-screen on phones, panel on computers; rendered by B:4156). Header: back chevron when in sub-view, title "Settings" (sub-view `country`: "Country / Region"), close X ("Close"; Esc closes). Opening Settings: from the phone bottom bar "You" / profile gear / side nav "Settings"; URL `/?open=settings` also opens it (`B:3265-3271`).

### 9.1 Rows in order (main view)
1. Identity block: avatar + username (or "Profile" if empty) + email; link "View profile" (-> `/u/<username>`) or "Edit Profile" if no valid handle.
2. Section "Settings":
   - "Account" (`accountSettings`) -> opens Account settings dialog (section 10).
   - "Appearance": 3-way radio icon switch Light / Dark / System (`light`,`dark`,`system`; aria labels). Calls `handleThemePreferenceChange` (9.2).
   - "Language": dropdown English / Türkçe / Deutsch. Calls `handleAppLanguageQuickChange` (6.3 quick-language).
   - "Country / Region": row showing current country name (localised via `Intl.DisplayNames` in the UI language) or "Not set"; opens country picker (9.3).
   - "Export Library" -> exports the library to an .xlsx (client-side `exportLibraryToExcel`; out of scope here).
3. Section "Admin" (only if `app_metadata.tester === true` or the user is feedback admin): switch "Tester tools button" (localStorage `liquid-bookshelf:tester-button` = `shown`/`hidden`, per browser only) ; if feedback admin: link "Admin page" -> `/admin/feedback`. Row opens Tester tools via `onOpenTesterTools`. Admin check: `GET /api/admin/me` (`components/feedback-menu.js:5-22`, `app/api/admin/me/route.js`) once per signed-in user -> JSON with `isAdmin: true|false` (non-ok = false). Android: ignore tester/admin unless required.
4. Section "Feedback": "Report a bug…" and "Suggest something…" (open feedback forms, `FeedbackMenu`; see feedback contract); admin-only "Admin page" link.
5. Section "Legal": "Terms of Service" -> `https://www.liquidbookshelf.com/terms`, "Privacy Policy" -> `/privacy` (new tab). Texts live in `lib/legal.js` (`termsSections`, `privacySections`, `LEGAL_UPDATED = 'November 5, 2026'`, version `2026-11-05`).
6. Section "Account": "Sign Out" (danger) with confirm dialog (section 5).
- Not present in Settings: delete account (no code path; Terms/Privacy tell users to ask via Report a bug/Suggest an idea), What's New replay, tutorial replay is not in this menu (the `onReplayTutorial` prop exists but is not wired in `accountPanelProps` B:3589-3619; replay lives in Tester tools). App version appears at the bottom of Account settings: "Liquid Bookshelf v4.0.3" (`APP_DISPLAY_VERSION`).
- The profile-page account menu (`components/profile-account-menu.js`) is a reduced variant: Account (-> `/?open=profile`), Appearance (System/Light/Dark, localStorage only: **does not save to auth metadata**), Language (`profiles.update app_language` + cookie), "Back to library", Feedback, Legal, Sign Out.

### 9.2 Theme — B:1815-1850
Values `light` | `dark` | `system` (default `system`; `normalizeTheme`). Stored: Supabase auth `user_metadata.themePreference` via `auth.updateUser({ data: { themePreference } })` and `localStorage["liquid-bookshelf:theme"]` (also written into `localStorage["liquid-bookshelf:<userId>"]` prefs with `viewMode`). On settle the saved metadata value is applied (`applySavedThemePreference`; a pending local change is not overridden). Failure -> warning toast "Couldn't save the theme. Try again." (local change still applies). Resolved theme: `system` follows `prefers-color-scheme` (applied via `data-theme`/`data-resolved-theme` on `<html>`).

### 9.3 Country / Region — B:1899-1932, B:840-865, `lib/book-search/country.js`
- Picker: shows "Current country" + name or "Not set"; search field "Search countries" (matches code, localised name, English name, aliases); list of ISO 3166-1 alpha-2 codes (full list `countryCodeList` in `lib/book-search/country.js:1`, ~249 codes) with the code in small text and a check on the selected one. Tap -> `saveCountryPreference(code)` (no `initializeLanguage`, so it does NOT change the UI language) -> toast "Country preference updated." / on error "Country preference could not be saved."; then returns to main view. Missing country columns = silent no-op. There is no "clear country" control.
- Stored in `profiles.country_code` (+ `country_initialized_at`). Used for search ranking (`buildBookSearchRequest(..., country)` in book-search; see search contract).
- **Auto-detection** (once per user, when profile ready && no `country_code` && no `country_initialized_at` && not already attempted this session): `GET /api/country` (`app/api/country/route.js`) -> `{"country":"DE"|null}` read from Vercel header `x-vercel-ip-country` (null if invalid/missing). If detected: `saveCountryPreference(detected, { detected: true, initializeLanguage: !languageInitializedAt })` -> upserts `country_code`, `country_initialized_at`, and, only if the user never chose a language (`language_initialized_at` empty), also `app_language = countryAppLanguage(country)` + `language_initialized_at`. Android has no Vercel geo header: use `GET /api/country` (works from the device's IP) or the device locale; behaviour on failure: do nothing.

### 9.4 Account menu helper: `accountPanelProps` B:3589-3619
`onEditProfile` opens the Account settings modal (`modal==='profile'`) with a back chevron to Settings when opened from there. Navigation stack/back: Account settings sub-pages return to the previous page; Esc/back closes the top layer.

---
## 10. Account settings dialog — `ProfileModal` B:6186-6531
Title "Account". Identity row: avatar (tap -> picture sub-page), username (saved) or "Reader", email or "Not signed in", button "View profile".
Group "Profile":
- "Username" text field with live availability icon (3.3). Cancel/Save bar appears only when the username draft differs from saved (`dirty`): buttons "Cancel" (reset) and "Save Changes" (disabled while saving or unless the changed username is `available`). Escape/outside-click with unsaved username -> "Discard unsaved changes?" / "Your unsaved changes will be lost." with "Save", "Discard", "Cancel".
- "Profile picture" row -> picture sub-page (title "Edit Profile Picture"): 8 default avatars grid, button "Change Profile Picture" (file picker), notes "Image selected. Save changes to upload it.", "Saving avatar...", error line; buttons "Back" and "Save Changes" (enabled when avatar/language/file differ). Save uses 6.3 "Save profile" (includes current `app_language` from the dialog draft).
Group "Sign-in":
- "Email" row (shows current email) -> "Change Email Address" panel: explanation "You may need to confirm your new email address before it changes."; read-only "Current Email"; input "New Email" (type email, required, placeholder name@example.com); first submit shows confirmation line "Change your email address?" (second submit actually submits); buttons "Back" and "Continue" (first press), which becomes "Change Email" (`confirmEmailChange`) on the second press (`EmailChangePanel` B:5773-5823; disabled while the new email is empty). Call: `supabase.auth.updateUser({ email: <trimmed lower-case> }, { emailRedirectTo: "<origin>/auth/confirm" })`. If new email empty or equal (case-insensitive) to current -> warning "Enter a different email address."; error -> friendly toast; success -> toast "Email change requested. Check your inbox to confirm it." and the modal closes. The email only changes after the user confirms via the emailed link.
- "Password" row ("Change Password") -> panel "Change Password": fields "Current Password" (hint "Enter your current password to verify your identity."), "New Password", "Confirm Password" (each with eye). Client validation: new length < 8 -> "Password must be at least 8 characters."; mismatch -> "Passwords do not match."; submit disabled while current password empty. Steps (B:4308-4324): (1) re-auth with `auth.signInWithPassword({ email: session.user.email, password: currentPassword })`; fail -> inline "Current password is incorrect."; (2) `auth.updateUser({ password: newPassword })`; error -> toast friendly + inline "Password could not be changed."; success -> toast "Password changed." and return to main view. (Google-only accounts have no password to verify; code does not special-case this: unclear/untested.)
- "Google" row: "Connected"/"Not connected" + button "Disconnect" (disabled when only one identity) / "Connect" (3.6 linking calls).
Footer text "Liquid Bookshelf v4.0.3".

---
## 11. Languages (i18n) — `lib/i18n.js`
- `appLanguages = [['en','English'],['tr','Türkçe'],['de','Deutsch']]` (labels shown in the dropdown as written).
- `dictionaries = { en: {...}, tr: {...}, de: {...} }`: flat string maps, **856 keys per language** (same key set; en at L9-815, tr L816-1622, de L1623-2433). Social strings are merged in from `lib/social/messages.js` (`socialMessages`, `Object.assign` at L2430). Keys are camelCase semantic ids (e.g. `signIn`, `usernameRules`, `contextTourFriendsTitle`, `testerResetYes`); feature groups share prefixes (`tour*`, `contextTour*`, `whatsNew*`, `tester*`, `profile*`, `social*`).
- Interpolation: `createTranslator(language)` returns `t(key, replacements)`; template lookup order: selected dictionary -> English -> the key itself; replacements substitute `{name}` placeholders via `replaceAll("{name}", String(value))` (e.g. `profileUnfriendConfirm`: "Remove {name} from your friends?"; `testerBookCount`: "{count} von höchstens {max} Büchern." in de). No plural rules/ICU; counts are handled with separate keys. Unknown language -> `en`. Missing keys render the key text (the What's New list relies on this to skip missing highlights).
- `normalizeAppLanguage(v)`: `['en','tr','de'].includes(v) ? v : 'en'`.
- Native Android: can export these three dictionaries to `strings.xml` (convert `{name}` to positional/named args). Dates/countries use the platform locale (`Intl.DisplayNames` for country names in the UI language).
- Server-rendered profile pages pick language from the profile's `app_language`/cookie `liquid-bookshelf-language` or the `Accept-Language` header (`profileLanguage`, first of en/tr/de by prefix; `lib/profile/view.js:27`).

### 11.1 Choosing the language
1. **Signed out**: stored in `localStorage["liquid_bookshelf_language"]` (only `en|tr|de` accepted). If none is stored, `GET /api/country` is called once; unless the user (or a signed-in user) already has a language, set `countryAppLanguage(country)` and store it (B:490-516). Picking from the sign-in dropdown writes the key and sets `pendingAuthLanguageRef` (B:522-527).
2. **Country -> language** (`countryAppLanguage`, `lib/book-search/country.js:38-41`): `TR -> tr`; `DE, AT, CH, LI, LU, NL -> de`; everything else `en`. (Owner's choice: NL -> de.) A separate map `countryDefaultLanguage` (TR tr, DE/AT/CH/LI de, GB/US/CA en) exists for **book search** language defaults, not for the UI.
3. **After sign-in**: profile `app_language` wins unless a pre-auth language is pending (then pre-auth value is applied and written to the profile; 6.2 step 9). New accounts start with the pre-auth language/`appLanguage` metadata.
4. **User choice later**: Settings -> Language (quick upsert, 6.3) and Account settings picture page (`app_language` rides on the profile save). Choosing sets `language_initialized_at` (once) so country auto-detection never overrides it afterwards. Auto-detection only sets the language when `language_initialized_at` is empty (existing accounts were back-filled with `created_at` by migration `20260816195000`).
5. **Sign out**: UI language reverts to the pre-auth stored language or `en` (B:1688).
6. Book *search language filter* (All Editions / Turkish / English / German) is a separate, session-only setting (`sessionStorage["liquid-bookshelf:book-search-language"]`, `readSearchLanguageSession` B:213) and is documented in the search contract.

---
## 12. Onboarding / What's New / tours (short)
State is all on `profiles` + this browser:
- **What's New splash** (`ReleaseSplash`, B:4441): shown once per `CURRENT_RELEASE_ID` when `profiles.last_seen_release !== '4.0.0'` (patch releases keep the id so it does not reappear), after profile load, when no tour/account-setup overlay is active, not on embedded profile pages. Eyebrow "What's New", title "Liquid Bookshelf 4.0", intro "A new look on phones and computers, profile pages, and filters you can combine.", bullets (only keys that exist): `whatsNewHighlightExperience`, `...Languages`, `...Discovery`, `...Covers` (English text in `lib/i18n.js`), buttons "View Full Update Notes" (opens `https://github.com/MrKatsuragi/liquid-bookshelf/releases/tag/v4.0.3`) and "Got it" -> upserts `last_seen_release: '4.0.0'`.
- **Welcome tour** (`OnboardingTour`, B:5928): shown automatically when `lastSeenRelease === currentReleaseId` and `onboardingCompleted` is false. `onboardingDone(completedAt)` = timestamp parses and `>= TOUR_REVISION_AT = '2026-11-05T04:00:00Z'` (`lib/onboarding.js`). Steps: welcome ("Welcome to Liquid Bookshelf" / "Here is a quick look at the main features."), search, (phones: filter sheet, Friends, Add Book, Inbox, You tabs; computers: Add Book, Inbox, picture, chips), feed (if books), first book card or empty library, share (if social active). Skip or Finish both write `profiles.onboarding_completed_at = max(now, TOUR_REVISION_AT)`; "replay" mode (from tester tools) writes nothing. Bumping `TOUR_REVISION_AT` shows the tour again to everyone.
- **Menu tours** (Select mode, Book Detail, Add Book, Friends, Inbox): one-off per menu; seen kinds saved in `profiles.seen_tours text[]` (values `selection`, `detail`, `add`, `friends`, `inbox`) and in localStorage `liquid-bookshelf:context-tours-v2`; union of both decides; if the column is missing only the browser copy counts (B:5880-5913).
- Getting-started checklist is localStorage-only per user (`liquid-bookshelf:getting-started:<userId>`).
- Tester "Start over" (server `lib/server/tester.js:206-208`) resets `user_metadata.legal_version/legal_accepted_at` to null and `profiles` `onboarding_completed=false, onboarding_completed_at=null, seen_tours=[], last_seen_release=null` (admin tool, not for the Android client).

---
## 13. Things Android must preserve / open questions
- Case-insensitive unique usernames, 3-32 chars, `[\p{L}\p{N}_.-]`; show availability live (350 ms debounce).
- Username login must go through `/api/auth/username-login` (needs the service key; never ship it in the app). Email login is direct to Supabase.
- Sign-out always returns to the sign-in screen; recovery sessions can only set a new password; password reset ends with global sign-out.
- Terms acceptance (`user_metadata.legal_version === '2026-11-05'`) and username presence gate the app after sign-in.
- Unclear / not in repo: auth-user trigger SQL (`CREATE TRIGGER ... ON auth.users`), base `profiles` table + RLS + `avatars` bucket policies, Supabase Auth settings (min password length, email-confirm required, redirect allow-list for a mobile deep link, Google client config), how an Android deep link would complete email-confirm/reset flows.
