# Liquid Bookshelf Roadmap 🚀

Ideas, improvements, and features that may be added in future versions.

This is a wishlist, not a release schedule. Priorities may change, and the
roadmap is not a promise that every idea will ship.

## Will Be Added

### 0. Improve Search 🔎

The search system is still an ongoing project: better ranking, edition
matching, localized results, series handling, and reliable discovery for books
that are harder to find.

### 1. Report Bug Button — ⭐⭐

✅ Shipped in v3.0.0.

Found something that should definitely not be doing that? Tell us before it
develops a personality.

### 2. Recommendation / Suggestion Button — ⭐⭐

✅ Shipped in v3.0.0.

A friendly way to send feature ideas from inside the app, kept separate from
actual bug reports.

### 3. Comic Support — ⭐⭐⭐⭐

First-class comic organization and metadata, not merely finding a comic in
search results.

### 4. Manga Support — ⭐⭐⭐⭐

First-class manga support with room for its own volumes, series handling,
edition behavior, and metadata UX.

### 5. Daily Random Book From Your Library — ⭐⭐⭐

✅ Shipped in v3.0.0.

Can't decide what to read? Fine. We'll choose one book from your own library
each day.

### 6. Public Book Ratings & Reviews — ⭐⭐⭐

✅ Shipped in v3.0.0.

An IMDb-style public rating and review system for books, while keeping private
library data separate from public review content.

### 7. Friend System — ⭐⭐⭐

✅ Shipped in v3.0.0.

Add or follow friends and let them view a library read-only. Friends must not be
able to edit, delete, or change statuses.

### 8. Hide a Book / Private Book Option — ⭐⭐

🔒 Requires Friend System first — otherwise we'd be hiding books from nobody.

### 9. Donation Page — ⭐⭐

A tasteful support page may eventually appear, along with a non-annoying
top-of-site banner when it launches.

### 10. Native/Desktop Apps — ⭐⭐⭐⭐

Only if Liquid Bookshelf reaches enough users: Android, Windows/PC, and possibly
iOS later. The website will keep running, and the same user/library data will
remain shared.

### 11. Stacked Vinyl-Style Bookshelf View — ⭐⭐

A purely fun alternative view where books sit almost like stacked vinyl records
on a shelf. It would complement the existing views, not replace them.

### 12. More Sign-Up / Sign-In Options — ⭐ TBD

Additional trustworthy identity providers may join the current options someday.
No provider is being promised yet.

## Future Product Directions — Documentation Only

These ideas are architectural context, not part of the current Preview:

- Add/Edit may eventually replace its separate lookup area with contextual
  discovery inside Book Name, Author, Publisher, ISBN, and related fields.
- Public ratings and reviews may be added while private library records remain
  separate from community content.
- A friend system may allow read-only library viewing.
- Friends may eventually send book suggestions through an inbox. A recipient
  could inspect one and add it in a distinct **Suggested / Unread** state; that
  state would not mean Owned or Borrowed.
- The Today's Pick area may later become a horizontal discovery stack with
  modules such as Top Rated, Recently Read, Read Again, and Friends'
  Recommendations.
- Cross-device library synchronization should eventually use a deliberate
  strategy such as Realtime or manual/stale revalidation, rather than reloading
  the full library whenever a tab regains focus.

None of these directions are implemented by the Today's Pick Preview.
