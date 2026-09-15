# Security dependency Preview verification

Baseline: main, 1236fe77e3250c74c251fa472ca68164a63e62d7, v2.3.2.
App and release metadata remain 2.3.2. No application compatibility changes.

## Resolution

| Package | Before | After | Dependency path |
| --- | --- | --- | --- |
| next | 16.3.0 | 16.3.5 | direct |
| sharp | 0.35.3 | 0.35.4 | next |
| nanoid | 3.3.17 | 3.3.19 | next > postcss |
| uuid | 8.3.2 | 11.1.1 | exceljs |
| js-yaml | 4.3.1 | 4.3.2 | eslint > @eslint/eslintrc |

Only next changes in package.json. The lockfile updates these packages and
Next's required @next/env, platform SWC binaries and @swc/helpers (0.5.23),
plus sharp's platform binaries and libvips (1.3.3). Original browser-data
resolutions were retained; frozen-lockfile install passes.

ExcelJS 4.4.0 is still the latest release and requests uuid ^8.3.0.
The override exceljs@4.4.0>uuid: 11.1.1 applies only to that parent.
It lives in pnpm-workspace.yaml because pnpm 11 ignores package.json's pnpm
field. UUID 11 retains CommonJS require and v4(), the only UUID API ExcelJS
uses. A regression test exercises UUID-backed conditional formatting and
XLSX export/reload. No broad override or new direct dependency was added.

## Release review

Reviewed Next.js releases 16.3.1 through 16.3.5:
https://github.com/vercel/next.js/releases/tag/v16.3.1
https://github.com/vercel/next.js/releases/tag/v16.3.2
https://github.com/vercel/next.js/releases/tag/v16.3.3
https://github.com/vercel/next.js/releases/tag/v16.3.4
https://github.com/vercel/next.js/releases/tag/v16.3.5
16.3.3 patches the critical vulnerabilities; 16.3.4 re-enables AVIF image
optimization; 16.3.5 contains image-cache and other bug fixes. No framework
migration is required by the reviewed notes. Build and tests pass unchanged.
UUID patch: https://github.com/uuidjs/uuid/releases/tag/v11.1.1

## Audit

Before: 6 advisories (2 critical, 3 high, 1 moderate).
After: 0 advisories (0 critical, 0 high, 0 moderate).
All five named packages resolve above the requested patched floors.
Dependabot's default-branch alerts may remain open until a later approved merge.

## Verification

- pnpm install --frozen-lockfile: pass.
- pnpm run lint: pass.
- pnpm run build: pass with Next 16.3.5.
- node --test scripts/*.test.mjs: 54 passed, 0 failed.
- pnpm run test:search: pass against localhost:3001.
- Existing tests cover auth hydration/session/password, profile, menu/Edit Book
  dismissal including Safari-like retargeting, mobile caret/input, tutorial,
  provider routing/ranking/normalization, cover import, and Add Book structure.
- Added ExcelJS export/reload and sharp PNG/JPEG/WebP/AVIF decode/resize tests.
- Local homepage: HTTP 200; sign-up and sign-in UI verified in browser.
- App source has no next/image or sharp imports; image configuration preserved.

## Manual verification boundary

The test browser has no authenticated account. Real email/password and Google
OAuth completion, Connected Accounts, profile/private library rendering, private
Storage images, uploads, Add/Edit Book dialogs, and physical iPad interactions
have not been exercised end-to-end. Static/unit coverage is not a substitute
for those checks. No user records, Storage objects, or auth settings were changed.

Production, main, release tags, Supabase schema/RLS, and the frozen backup are
outside this change. Preview deployment status is reported separately.
