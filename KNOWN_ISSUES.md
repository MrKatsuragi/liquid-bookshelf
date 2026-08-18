# Known Issues 🐛

This page tracks the few things Liquid Bookshelf is still keeping an eye on.

If you discover something that isn't listed here, feel free to open an issue.

## Current Issues

### 🕵️ Google Auth occasionally has an identity crisis

Every now and then, signing in with Google and Supabase can briefly make Liquid
Bookshelf act like it has forgotten which shelf belongs to you. An empty
library or an odd account state may appear before the session settles.

We are still investigating the Google OAuth ↔ Supabase session handshake, so we
will not pretend the exact cause is solved. If your library looks empty after
Google sign-in, refreshing currently tends to bring it back.

⚠️ Your books are not being deleted. They are just playing hide-and-seek with
the session for a moment.

---

That's all we know about for now. 🎉

Hopefully this section stays short.
