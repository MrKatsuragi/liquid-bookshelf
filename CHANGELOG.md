# Changelog

## v2.0.0

Major Liquid Bookshelf release with the preview improvements promoted to stable.

### Added

- Expanded multilingual book search flow with All/TR/EN/DE modes.
- App UI localization support for English, Turkish, and German.
- Saved book metadata fields for language, publisher, publication year, and ISBN.
- Excel library export and private Storage-backed custom book covers.
- Mobile onboarding/tutorial flow and preview-tested toolbar/account menu refinements.

### Fixed

- Improved mobile menu dismissal so outside taps do not open book cards underneath.
- Improved mobile Add/Edit layout, cover handling, and metadata persistence.

## v1.0.0

First stable public Liquid Bookshelf release.

### Added

- Final Liquid Bookshelf branding, logo, and favicon assets.
- Account-synced profile records with private Supabase Storage-backed custom avatars.
- Stable release documentation for setup, project context, changelog, and roadmap.
- Release lint script for JavaScript source validation.

### Stable Features

- Private Supabase Auth sign-in/sign-up with email confirmation.
- Supabase Postgres persistence for books, tags, categories, profiles, and reading/lending state.
- Add, edit, delete, search, sort, filter, and bulk action workflows.
- Google Books-powered automatic title, author, and cover lookup.
- Owned, Lent, Borrowed, Read, and Unread states with compact badges and quick actions.
- Tag chips with comma/Enter creation, duplicate prevention, removal, and edit support.
- Dense List view, Medium Grid view, and Large Cover view.
- Light, Dark, and System themes with account synchronization.
- Built-in avatars plus cross-device custom profile picture sync.
- SSR cookie cleanup to avoid oversized auth cookies and Vercel 494 errors.

### Completed From Pre-Release

- v0.5.0 beta/stabilization milestone is complete and superseded by v1.0.0.

## v0.5.0

Beta/stabilization release completed before v1.0.0.

### Added

- Private Supabase-backed personal library with books, tags, categories, and profile records.
- Book add/edit/delete/search/sort/filter workflows.
- Google Books-powered cover, title, and author lookup.
- Lent/Borrowed/Owned book states with in-app lending flow.
- Read/Unread status with badges, filters, and quick actions.
- Tag chip entry with comma/Enter support and duplicate prevention.
- List, medium grid, and large cover views.
- Light, Dark, and System themes.
- Built-in avatars and private Supabase Storage-backed custom profile pictures.
- Auth-only email confirmation route at `/auth/confirm`.

### Fixed

- Prevented custom profile image data from being stored in Supabase Auth metadata.
- Added SSR cookie cleanup to avoid oversized auth cookies and Vercel 494 errors.
- Reworked profile save/discard behavior so saved changes become the new baseline.
- Replaced browser-native prompts/confirms with in-app dialogs for normal app actions.
- Improved mobile segmented controls, toolbar sizing, and tab ordering.
- Hardened the new-user profile trigger so it is not callable through the public API.

### Database

- Added `public.profiles`.
- Added private `avatars` Storage bucket.
- Added per-user profile RLS policies.
- Added per-user Storage object policies using the user's folder.
- Added existing-user profile migration.
- Added safe `handle_new_user()` trigger for future signups.
- Cleaned old image-related Auth metadata keys.
