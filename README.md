# Openlist

A small, calm to-do list app with real user accounts. Sign up, make lists,
tick things off — your lists are stored on the server, so they are waiting
for you on any device you sign in on.

**Live app:** https://openlist.pgwiz.cloud

**Test account** (seeded with a "Launch Readiness" list, some items done,
some open):

- Email: `tester@openlist.pgwiz.cloud`
- Password: `OpenlistDemo2026!`

## What was built

Everything in the brief, plus a few stretch goals that earned their place:

- **Auth** — sign up, log in, log out. Sessions persist across refreshes
  (30-day httpOnly cookie). Signed-out visitors only ever see the login
  screen; there is no list data in the page until you sign in.
- **Clear errors** — empty fields, wrong password and duplicate accounts
  all say what happened, inline, where you are looking.
- **Lists** — create, rename, delete (with a confirmation step). The
  sidebar shows a live open-item count per list.
- **Items** — add from the quick-capture box, edit in the side drawer,
  tick done (struck through, sinks to the bottom), tick back open, delete.
- **Isolation** — every API query is scoped to the signed-in user. Knowing
  another user's list id gets you a 404, not their data. This is checked
  by the 100-user test script.
- **Stretch goals included** — due dates with overdue highlighting,
  All / Open / Done filter, search, clear completed, completion meter,
  keyboard-friendly controls with screen-reader labels, responsive layout
  (the sidebar becomes a drawer on phones).
- **Profile tab** — change your display name and password, and see every
  device signed in as you. Sessions are server-side records, so you can
  sign out one device or all other devices; changing your password signs
  out everywhere else automatically.
- **Notifications tab** — due/overdue items, account changes and
  announcements live in their own tab with an unread badge, filters,
  mark-read and clear-read. Nothing notification-shaped sits on top of
  the workspace.
- **Super Admin tab** — the account that signs in with the
  `MAIN_ADMIN_EMAIL` address (set in the environment) is automatically
  the main (super) admin. Nobody else can claim it; it is checked on
  the server on every session. The Super Admin tab shows stats and
  every user, and only the main admin can run operations: send an
  announcement to the Notifications tab, make/remove admins,
  disable/enable accounts, delete a user with their data, and clean up
  load-test accounts. Every operation is audit-logged. Other admins
  see the same tab read-only.

The look follows the *Editorial Clarity* design philosophy: Newsreader
serif for greetings and titles, Inter for data, quiet white/lavender
surfaces, deep indigo for actions, and the signature cobalt frame with
its sky-blue offset shadow (popups only — pages have no outer frame).

Illustrations are by [Icons8](https://icons8.com) — free 100px PNGs
(3D Fluency bell/admin/users/shield and Dusk checklist/tasklist, chosen
to match the indigo/lavender palette), served from the Icons8 CDN with
the attribution link in the app and landing footers, as the free
licence requires. The original files are not redistributed in this
repo. Custom UI icons live in `public/icons/`.

## Stack and hosting

- **Next.js** (App Router) — one codebase for the page and the API routes.
- **MongoDB** — a small self-hosted "micro" MongoDB (auth enabled,
  memory-capped) on a VPS. Its port is firewalled; only the data server
  next to it can reach it. Users, lists and items are plain collections;
  passwords are bcrypt-hashed, never stored in plain text.
- **Data server** — on Vercel, `/api/*` is proxied (see `next.config.mjs`,
  `API_ORIGIN`) to the same Next.js code running on the VPS beside
  MongoDB, over HTTPS. Pages are served by Vercel. The VPS must stay up
  for the app to work, so it is monitored through `/api/health`.
- **SQLite fallback** — if `MONGODB_URI` is not set, the app uses a local
  SQLite file instead (`data/openlist.sqlite`, or `SQLITE_PATH`), through
  the same collection API, and seeds a demo user (below). Handy for a
  fresh clone or a small self-hosted box; on serverless hosts the
  filesystem is ephemeral, so production should set `MONGODB_URI`.
  `/api/health` reports which backend is live (`"backend": "sqlite"` or
  `"mongodb"`).
- **Vercel** — hosting, linked to this repository, so every push to
  `main` deploys. Custom domain: `openlist.pgwiz.cloud` (DNS on
  Cloudflare).
- Secrets (`MONGODB_URI`, `AUTH_SECRET`) live in Vercel environment
  variables, never in this repo.

## Run it locally

You need Node 22+ (for the built-in SQLite fallback). MongoDB is optional
locally.

Zero-setup, on the SQLite fallback:

```bash
git clone https://github.com/pgwiz/openlist.git
cd openlist
npm install
npm run dev                  # http://localhost:3000
```

With no `MONGODB_URI` set, the app creates `data/openlist.sqlite` and
seeds a demo user you can sign in with straight away:

- Email: `demo@openlist.local`
- Password: `openlist-demo`

(Seeded with a "Demo list" — two open items, one done. It is only created
on the SQLite fallback, never on MongoDB, and only if it does not already
exist, so changing its password sticks.)

To use MongoDB instead (local `mongod`, Atlas, or any hosted instance):

```bash
cp .env.example .env.local   # then edit the values
npm run dev
```

`.env.local` variables:

| Variable | What it is |
| --- | --- |
| `MONGODB_URI` | Connection string, e.g. `mongodb://127.0.0.1:27017/openlist`. Leave unset for the SQLite fallback |
| `MONGODB_DB` | Database name (default `openlist`) |
| `SQLITE_PATH` | SQLite file path (default `data/openlist.sqlite`) |
| `AUTH_SECRET` | Long random string used to sign session cookies. **Required in production** |
| `MAIN_ADMIN_EMAIL` | Email that claims main admin on sign-in. No default; unset means no main admin |

Handy scripts:

```bash
npm test                                   # unit tests
BASE_URL=http://localhost:3000 npm run seed:test-account
BASE_URL=http://localhost:3000 npm run test:100-users
```

The 100-user script creates 100 accounts against a running instance,
gives each a list with items, verifies open counts, and proves one user
cannot read or rename another user's list.

## Known issues

- No password reset by email yet (stretch goal, not built). If you forget
  your password, an admin has to reset it in the database.
- No rate limiting on login or sign-up yet.
- Sign-up does not verify email ownership; the main-admin email must be
  registered by its owner before the app is made public.
- The database is a single small MongoDB node — fine for this scale, but
  it is not replicated. Backups are the operator's job.
- Load-test accounts from `test:100-users` are left in the database
  (clearly named `loadtest-…@openlist.test`) unless cleaned up manually.
