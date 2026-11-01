# Friends and book sharing: Preview prototype

This is an interactive UI demo, gated by the existing Preview/dev flag and a production-hostname denylist. Normal navigation stays at `/`; Friends, Inbox, friend libraries and book pickers are in-place dialogs. All readers, requests, recommendations and send confirmations are fictional. Default avatars and illustrated demo covers are local assets.

The demo reducer holds state only in memory and is scoped to the current authenticated user. Switching accounts or signing out clears it; reloading resets it. No API, Supabase client, localStorage, IndexedDB, notification service or native share sheet is used by the social module.

Accepted recommendations are a separate display layer over the authoritative library. They never enter the real `books` state, the persistent library cache, manifest synchronization, daily-pick persistence, export, or bulk mutations. They are read-only in this demo. Reload removes them. Duplicate detection compares normalized canonical identity, including equivalent ISBN-10/ISBN-13 editions.

## Reading room flow

Friends and Inbox are integrated into the main library toolbar. Mobile uses one compact social control with the inbox count; the account menu contains only profile and settings actions. Rounded warm-paper surfaces, muted accents and serif book headings follow the existing shelf and Book Detail themes. Sharing uses three explicit steps: choose a book with its cached cover, choose a friend, then review and press Send. Book Detail preselects the current book; a friend row preselects the recipient while still allowing a different friend. Selecting either item alone never sends. Shelf book covers reuse the existing Cover component and private image cache; synthetic inbox artwork stays local.

## Suggested and ownership

Suggested means someone recommended the book. It does not mean the recipient owns, borrowed, or lent it. The demo stores `recommendation_source: 'friend'`, `preview_suggested: true`, `status: 'suggested'`, and `is_read: false`, rendering **UNREAD + SUGGESTED**. Owned means the user owns a copy; Borrowed means a copy borrowed from someone; Lent means an owned copy is being lent out. These are separate concepts.

A future implementation may let the user acquire a suggested book and set Owned or Borrowed while retaining its recommendation provenance. Suggested books may become eligible for Today's Pick. The Preview supports local Suggested → Owned conversion while preserving read status. Changes to real daily-pick/database behavior are part of this demo.

## Future backend proposal — notes only, no migrations

`friend_requests` / `friendships`: requester_user_id, recipient_user_id, status, created_at, accepted_at. Reject self-requests. Use a unique unordered user pair to prevent reverse-direction duplicates and a transaction to accept/reject requests. Participants alone can see pending requests; an accepted friendship grants read-only access only to explicitly shared library fields. Do not grant friend updates/deletes to books, tags, reading status, covers, or ownership.

`book_shares`: sender_user_id, recipient_user_id, canonical_book_id, optional_message, status, created_at, responded_at. Require an accepted friendship and validate canonical identity server-side. Sender and recipient alone may view a share; recipient alone accepts/ignores it. Enforce idempotent acceptance and canonical duplicate protection in a transaction. Add abuse limits and bounded messages before enabling real sends.

Inbox should initially derive from pending book shares and friend requests. A later `notifications` model may support other events, but a generic notification backend and delivery service are intentionally deferred.

Real search must use **username only**, with a bounded public identity projection of username and profile picture. Never search or expose account email, private profile fields, private admin information, signed private asset paths, or unrestricted library records. Define explicit friendship visibility, blocking, revocation, rate limits and RLS tests before enabling any real access. Real cover/avatar sharing needs an intentional authorization/cache policy; the demo cannot be used as that policy.

The original Preview demo remains ephemeral. A later unpublished local implementation now has nine UNAPPLIED social migrations and an account-scoped API/UI adapter; see local-optimization-social-progress.md for current verification and remaining work. No migration has been applied and hosted Supabase/notifications remain untouched.
