# Liquid Bookshelf

A private Next.js personal library app for Vercel, with Supabase authentication and database storage.

## What It Does

- Sign in privately with Supabase Auth.
- Add, edit, delete, search, sort, and filter books.
- Search Google Books while typing to fill title, author, and cover.
- Edit the author and cover before saving.
- Mark books as owned, lent, or borrowed.
- Lent books ask who has the book.
- Borrowed books stay visible with a `BORROWED` tag.
- Add multiple comma-separated tags to every book.
- Create custom tabs/categories and attach books to them.
- Built for Vercel deployment through GitHub.

## Simple Setup

1. Create a Supabase project.
2. Open the Supabase SQL editor and run `supabase.schema.sql`.
3. Copy `.env.example` to `.env.local`.
4. Add your Supabase project URL and publishable key.
5. Run:

```bash
pnpm install
pnpm dev
```

Never commit `.env.local`. It is already ignored by Git.

## Vercel

Add these same variables in Vercel Project Settings before deploying:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

Only use the Supabase publishable key in this app. Never use the service role key in frontend or GitHub files.
