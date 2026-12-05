# Testing report (5 December 2026)

Environment: Linux, Chromium, local stand-in (PostgreSQL 16 plus a small Python server). **Not real Supabase.**

## Tested and passing
**Security rules (16 tests, `tests/test_security.py`):** closed tables, signed-out access refused, adults only and ownership, mutual match and chat privacy, silent decline, playdate confirmation, blocking, private posts and photos, storage folder isolation, staff-only moderation, rate limit, account deletion, stories (followers bar, viewer list, 24-hour expiry, private-pet stories need follow approval, owner-only delete), global city matching (free-text city/area, case-insensitive in Discover), AI companions (staff-only creation, always labelled, never in Discover, cannot match, daily post once a day, companion chat refuses meetings/contact sharing, new members are welcomed by a companion).

**Browser (38 flows, `tests/e2e.py`):** sign up and 18+ check; pet setup with photo; photo post; discover, pass, undo, filters; interest with note; accept and match; messages both ways; playdate; follow, like, comments; notifications; settings, second pet, edit profile; reload keeps session; report; moderator hides a post; block and unblock; shared link after log in; wrong password; account deletion; log out; app files cached and page opens offline; withdraw interest; decline; follow approval on a private profile; unmatch; account suspension; no sideways scrolling on main screens at 320px; emoji picker and large emoji messages; double-tap like; stories: share a story, it appears in the stories bar, owner opens it with no viewers, a follower watches it, and the owner then sees that pet in the viewers list; AI companions: staff creates one, it posts daily activity, a new member is welcomed by it, its profile shows the AI banner, its feed post is badged, and its chat replies and refuses a meeting.

Phone width 390px (landing, discover, chat checked for sideways scrolling) and one desktop profile page.

**Code check:** TypeScript passes, using loose stand-in types for React (`types/shim.d.ts`), so it is weaker than a normal check.

## Not tested
- Double-tap and the emoji picker on a real touch screen
- A real Supabase project: SQL, accounts, email confirmation, password reset, photo storage
- Google sign-in
- Windows, and a real `npm install` (package downloads were blocked where this was built, so there is no lock file)
- Real phones, Safari, iPhone and Android installation
- Cancelling a playdate, deleting your own post, changing or resetting a password, and the install button, through the screens
- Accessibility with a screen reader, many users at once, an independent security review

## Not implemented
Reels, communities, events, push notifications, saved posts, multi-photo posts, realtime connections, full Malayalam, distance search, breeding, payments.
