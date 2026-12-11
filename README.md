# Koottu (കൂട്ട്)

Find a safe walk / play buddy for your pet, near you, this week. A mobile-first installable web app for pet parents. See CRITIQUE.md for the honest product critique behind this direction.

**Status:** tested on a local stand-in only. It has **not** yet run against a real Supabase project or on Windows. See TESTING.md.

Built with React, TypeScript and Supabase (database, accounts, photo storage). It does not use Next.js, Tailwind or the supabase-js library.

## Run it on Windows (step by step)

### A. Install the tools (once)
1. Install **Node.js LTS**, version 22 or newer, from https://nodejs.org
2. Install **VS Code** from https://code.visualstudio.com

### B. Open the project
1. Right-click the zip and choose **Extract All**.
2. In VS Code: **File → Open Folder**, then choose the `koottu` folder (the one containing `package.json`).
3. Open **Terminal → New Terminal**. In the dropdown beside the + button, choose **Command Prompt**. (PowerShell may refuse to run `npm` with a "scripts is disabled" error.)

### C. Install and start
```
node -v
npm install
npm run build
npm run preview
```
Open http://localhost:5173. You should see the landing page. Until step D is done, sign-up shows "not connected to a database yet" and its button stays disabled. That is expected.

Press **Ctrl+C** in the terminal to stop.

### D. Connect a Supabase TEST project
1. Create an account at https://supabase.com and a new project. Choose the Mumbai region. Keep the database password private.
2. Open **SQL Editor**. Run these files one at a time, in order, by pasting each one and pressing Run:
   - `supabase/migrations/0001_schema.sql`
   - `supabase/migrations/0002_functions.sql`
   - `supabase/migrations/0003_storage.sql`
   - `supabase/migrations/0004_stories.sql`
   - `supabase/migrations/0005_global_location.sql`
   - `supabase/migrations/0006_companions.sql`
   - `supabase/migrations/0007_relevance_pass.sql`

   **Do not run `supabase/local/shim.sql`.** If any file shows an error, stop and copy the exact message.
3. In the Authentication settings:
   - For testing only, turn **Confirm email** off.
   - Set the Site URL to `http://localhost:5173/` and add the same address to the redirect URLs.
4. Copy the **Project URL** and the **publishable key** (or the older **anon** key) from the project's API settings.
5. Put them in `public/config.js`. Edit that file, not the copy in `dist`.
6. Run `npm run build`, then `npm run preview`, and reload the page.

**Never** put the `secret` or `service_role` key in this project.

### E. Try it with two accounts
Use a normal window and a private window, each with a different email address. Create a pet in each, send interest from one, accept in the other, then chat.

### F. Make yourself a moderator
In Supabase, copy your user's ID from Authentication → Users, then run in SQL Editor:
```sql
insert into public.staff values ('paste-your-user-id-here');
```
A "Moderation queue" button then appears in Settings.

## Before real people use it
- Turn **Confirm email** back on and configure your own email (SMTP) service. The built-in one is only for light testing.
- Publish the `dist` folder on an HTTPS static host, then change the Site URL and redirect URLs to that address.
- Add a privacy policy, terms and a grievance contact, and have them checked by a lawyer.
- Decide who reviews reports, and how quickly.

## Folders
| Folder | Contents |
|---|---|
| `src/` | App screens and styles |
| `public/` | Page, settings (`config.js`), icons, install and offline files |
| `supabase/migrations/` | Database SQL for Supabase |
| `supabase/local/`, `dev/db.sh`, `dev/server.py`, `dev/pg.py` | Linux-only local stand-in, used for testing |
| `tests/` | Security tests and browser test |
| `dist/` | Built website (made by `npm run build`) |

## Linux testing (not needed on Windows)
Needs PostgreSQL 16, Python 3 with Flask, PyJWT, Pillow, pytest and Playwright.
```
npm run build
dev/db.sh koottu_test && python3 -m pytest -q tests
dev/db.sh koottu_e2e && python3 tests/e2e.py
```

See ROADMAP.md for what comes next.

## Not in this release
Reels and video, communities and events, push notifications, saved posts, multi-photo posts, live connections (chat refreshes every few seconds), full Malayalam, distance-based search, breeding. Account deletion is immediate. Google sign-in is off unless you configure it.

## Relevance Pass (December 2026) — what Amal must do
After pulling this version: in the Supabase **SQL Editor**, run
`supabase/migrations/0007_relevance_pass.sql` once, after 0004, 0005 and 0006
(in that order, if they are not already run). Then locally:
`git pull`, `npm run build`, `npm run preview`.
0007 adds temperament / good-with / walk-time / vaccination fields, the daily
walk log and streak, walk plans with a safety check-in, honest compatibility
ranking in Discover, and a staff-only verified-parent badge. It is additive:
existing pets and plans keep working. Until 0007 is run, the new screens will
error where they call the new functions — run it before testing this version.
