# Project Context

## Product

Liquid Bookshelf is a private, account-based personal library. The app is designed for a non-programmer owner who wants a simple website reachable from anywhere, with persistent data and a polished liquid-glass style.

Stable public release: `v1.0.0` / Liquid Bookshelf v1.0.

## Current Architecture

- Frontend: Next.js App Router with a client-heavy library UI in `components/bookshelf-app.js`.
- Auth: Supabase Auth via `@supabase/ssr`.
- Database: Supabase Postgres tables in `public` with RLS enabled.
- Storage: private Supabase Storage bucket `avatars` for custom profile pictures.
- Deployment: Vercel connected to GitHub repository `MrKatsuragi/liquid-bookshelf`.

## Data Model

- `books`: user-owned book records with title, author, cover URL, ownership/lending state, read state, and timestamps.
- `tags`: per-user reusable tag names.
- `categories`: per-user custom tabs/categories.
- `book_tags`: many-to-many book/tag links.
- `book_categories`: many-to-many book/category links.
- `profiles`: per-user profile display data.

## Profile Pictures

Custom profile pictures must never be stored in Supabase Auth metadata. The current approach is:

- Upload compressed image files to `avatars/<USER_ID>/...`.
- Store only `avatar_path` in `public.profiles`.
- Display private files through short-lived signed URLs.
- Store built-in avatar IDs in `public.profiles.profile_avatar_id`.

Auth metadata may keep small cosmetic values such as `themePreference`, but image data, base64 strings, blobs, and data URLs are forbidden.

## Safety Rules

- Do not commit `.env.local` or any private secrets.
- Use Supabase MCP for schema, RLS, Storage, and metadata changes.
- Ask before destructive, paid, or irreversible changes.
- Preserve existing users, books, tags, lending data, RLS, and deployment unless explicitly asked otherwise.
