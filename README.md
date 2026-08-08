# Liquid Bookshelf

Liquid Bookshelf is a private personal library app built with Next.js for Vercel and Supabase. It helps one signed-in user account track books, covers, tags, lending, borrowing, read status, themes, and profile settings across devices.

## Stable Release

Current stable version: `v1.0.0`

## Features

- Supabase Auth sign-in/sign-up with email confirmation support.
- Supabase Postgres persistence for books, tags, categories, and profiles.
- Add, edit, delete, search, sort, and filter books.
- Google Books-powered title/author/cover suggestions while adding books.
- Owned, Lent, and Borrowed book states.
- In-app lending dialog that records who has a lent book.
- Read/Unread status with quick actions and filters.
- Tag chips with comma/Enter entry, duplicate prevention, and removal.
- List, medium grid, and large cover views.
- Tabs for All, My Library, Lent, Borrowed, Read, Unread, plus custom categories.
- Light, Dark, and System themes.
- Built-in avatars plus private Supabase Storage-backed custom profile pictures.
- SSR cookie sanitizer to prevent oversized image metadata from entering Auth cookies.

## Tech Stack

- Next.js App Router
- React
- Supabase Auth
- Supabase Postgres with RLS
- Supabase Storage
- Vercel deployment

## Environment Variables

Create `.env.local` for local development:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

Only use a Supabase publishable key in this frontend app. Never commit `.env.local`, service-role keys, database passwords, or other private secrets.

## Database Setup

For a fresh project, run:

```text
supabase.schema.sql
```

For an existing pre-v0.5 Bookshelf project, run:

```text
supabase.v0.5-profiles-storage.sql
```

The v0.5 migration creates `public.profiles`, the private `avatars` Storage bucket, owner-scoped RLS policies, Storage policies, a safe new-user profile trigger, and cleanup for old image metadata.

## Development

```bash
pnpm install
pnpm dev
pnpm run lint
pnpm run build
```

## Deployment

The app is intended for Vercel. Configure the same environment variables in Vercel Project Settings, then deploy from the connected GitHub repository.
