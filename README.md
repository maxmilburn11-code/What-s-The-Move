# Bar Crawl 🍻

A mobile-first nightlife app for **Athens, Ohio**. It shows live bar wait times (staff updates and crowd reports side by side), drink and food deals, events, menus and photo "Vibe Checks" for Court Street and nearby bars.

Source: github.com/maxmilburn11-code/What-s-The-Move

Built with **Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Lucide icons · Supabase (Auth, Postgres, Storage)**. It deploys for free on **Vercel + the Supabase free tier**.

> **It works on first boot.** With no Supabase keys, the app runs in **Demo Mode** using local sample data for all 19 venues, so you can click through everything right away.

---

## 1. Run it locally (Demo Mode, 2 minutes)

Requirements: **Node.js 20.9 or newer** (Node 22 recommended).

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. A cyan **DEMO MODE** bar appears at the top. In Demo Mode:

- You start signed in as **Demo Student**. Sign up, log in and log out all work locally.
- Demo accounts (password `demo1234`): `student@demo.app` (user), `venue@demo.app` (venue admin for The Pub), `admin@demo.app` (super admin).
- **Profile → Demo & presentation → Presentation Role Preview** switches instantly between the User, Venue Admin and Super Admin views. This is handy for a class demo.
- Posts, wait reports and admin edits are saved in your browser's localStorage. **Reset demo data** restores the original sample data.
- Sample timestamps slide forward automatically, so the data always looks like it is from tonight.

---

## 2. Connect Supabase (free tier)

### 2.1 Create the project
1. Go to <https://supabase.com>, sign in and click **New project**. Pick any name, set a database password and choose a region near Ohio (for example `us-east-1`).
2. Wait about a minute for it to finish provisioning.

### 2.2 Run the schema (tables, security, storage, seed data)
1. In the Supabase dashboard, open **SQL Editor → New query**.
2. Paste the **entire** contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.

The script is **idempotent**, so it is safe to run again. It creates:
- Tables: `bars`, `profiles`, `wait_reports`, `deals`, `events`, `menu_items`, `vibe_checks`, `vibe_flags`
- A trigger that **automatically creates a `profiles` row** for every new user (plus a backfill for existing users)
- **Row Level Security** policies for all three roles (see §5)
- Public storage buckets **`vibe-checks`** and **`menus`**, with upload policies
- **Seed data**: 19 Athens venues with deals, events, menus, crowd reports and Vibe Checks

> Tip: running the file again refreshes the sample crowd reports, Vibe Checks and event dates so the demo looks fresh on presentation day. It won't duplicate rows or overwrite bars you edited.

### 2.3 Turn OFF "Confirm email" so signups are instant
1. Go to **Authentication → Sign In / Providers** (called **Authentication → Providers → Email** in older dashboards).
2. Under **Email**, switch **Confirm email** OFF and click **Save**.

If you leave it on, new users have to click a link in their inbox before they can log in. The app shows a clear message when that happens.

### 2.4 Add your keys
1. In Supabase, open **Project Settings → API** (or **Data API / API Keys**).
2. Copy the **Project URL** and the **anon / publishable** key.
3. Create `.env.local` from the template:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...   # anon / publishable key
NEXT_PUBLIC_FORCE_DEMO=false
```

4. Restart `npm run dev`. The DEMO MODE bar disappears and the app now reads from and writes to Supabase.

> **Stuck in Demo Mode?** Open **Profile → Database connection** (shown while the app is in Demo Mode, and to super admins once it is live). It shows whether the build received your URL and key, whether Demo Mode is switched on in your browser, and has a **Test connection** button that tells you if the key is wrong or the tables are missing. On Vercel, environment variables only take effect after a **redeploy**. The key may be named either `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

> Never put the **service_role** key in this app. Only the public anon key is used, and RLS protects the data.

### 2.5 Make yourself a Super Admin
1. Sign up in the app with your own email.
2. In the Supabase SQL Editor, run:

```sql
update public.profiles set role = 'super_admin' where email = 'you@example.com';
```

3. Refresh the app. **Profile → Platform Admin** is now available. From there you can promote other accounts to **Venue Admin** and link them to a bar. No more SQL is needed.

---

## 3. Deploy to Vercel (free)

1. Push this folder to a GitHub repository.
2. At <https://vercel.com/new>, import the repository. Vercel auto-detects Next.js, so you don't need to change any build settings.
3. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and optionally `NEXT_PUBLIC_FORCE_DEMO`).
4. Click **Deploy**.
5. Back in Supabase, go to **Authentication → URL Configuration** and set **Site URL** to your Vercel URL (for example `https://bar-crawl.vercel.app`).

**Demo-only deploy:** deploy without any env vars and the live site runs in Demo Mode. Each visitor gets their own local sample data.

**Presentation trick:** with Supabase connected, a **super admin** can flip **Profile → Demo Mode** to switch their own browser to local sample data. Regular users and signed-out visitors always get live data and never see the toggle (or the Database connection panel). The toggle is re-checked against Supabase on every load, so it switches itself off if the account is no longer a super admin. You can also set `NEXT_PUBLIC_FORCE_DEMO=true` to lock the whole deployment into Demo Mode.

---

## 4. Features

| Area | What's included |
|---|---|
| **Tonight (home)** | Fast list of all bars (no map). Search by name, deal, music or menu. Filters: Open Now, Short Line (<15m), Drink Deals, Food Deals, Live Music/Events, Matches My Preferences. Sort by Shortest Wait, Most Active Vibe or A–Z. Open/closed status uses Athens (Eastern) time and handles bars that close after midnight. |
| **+ Post** | Center nav button. Pick a bar (tap 1), then tap a wait bucket (tap 2), or switch to Vibe Check. |
| **Dual wait system** | Every card and detail page shows the **Venue / Staff** update (wait bucket, capacity, cover, "Updated 12m ago by Staff") next to the **Crowd Estimate**. The crowd number is a recency-weighted average of reports from the last 2 hours, with a report count and a 1-tap **Still Accurate?** button. A **Crowd vs. Staff Mismatch** badge appears when the two differ by 2 or more buckets. Staff updates older than 2 hours are marked stale. |
| **Vibe Checks** | Take a photo with the phone camera or upload a file. Photos are compressed in the browser to under 500 KB and stored in the `vibe-checks` bucket. Posts without a photo get a styled fallback card. Includes crowd and music tags, a 140-character caption, and **Live** (<2h) / **Earlier Tonight** (2–6h) badges. |
| **Moderation** | Users can report posts. A post with 3 reports is hidden automatically. Super Admins can restore or delete it. |
| **Bar detail** | Tabs: Overview & Wait · Vibe Checks · Deals & Events · Menu. Also shows weekly hours and recent crowd reports. |
| **Deals & Events tab** | All deals and events across Athens, filterable by day of week (defaults to tonight) and by category. |
| **Vibe Feed** | Live chronological photo feed with Live-only, crowd and music filters. |
| **Accounts** | Sign up with full name, email, phone, preference chips and a required Terms checkbox (the terms open in a modal). Users can edit preferences, save bars, and **permanently delete their account** (Profile → Delete my account removes their login, profile, posts, photos and reports). |
| **Manage My Bar** (venue admin) | One-tap wait, capacity and cover updates, plus add/edit/delete for deals, events, menu items and a menu photo. Restricted by RLS to the venue admin's `assigned_bar_id`. |
| **Platform Admin** (super admin) | Create, edit and delete bars (including weekly hours). Manage any bar's live status, deals, events and menu. Assign or revoke roles and link venue admins to bars. Moderation queue. |

---

## 5. Security model (Row Level Security)

| Table | Read | Write |
|---|---|---|
| `bars` | everyone | super admin: insert/delete · super admin or that bar's venue admin: update |
| `deals`, `events`, `menu_items` | everyone | super admin, or venue admin where `bar_id = assigned_bar_id` |
| `wait_reports` | everyone | signed-in users insert their own |
| `vibe_checks` | everyone (hidden posts: only admins and the author) | users insert their own · author or super admin delete · super admin hide/restore |
| `vibe_flags` | own flags, super admin | signed-in users insert their own |
| `profiles` | own row; super admin sees all | own row (a trigger blocks changes to your own `role` / `assigned_bar_id`); super admin can edit anyone |
| Storage `vibe-checks` | public | users upload only into their own `<user_id>/` folder |
| Storage `menus` | public | super admin or that bar's venue admin, in `<bar_id>/` |

Vibe Checks store only the poster's first name, so the public feed never reads other users' email or phone number.

The schema and every policy above were tested against a local Postgres (PGlite) before delivery. The tests covered running the schema twice, the signup trigger, blocked self-promotion, venue admin scoping and storage folder rules.

---

## 6. Project structure

```
src/
  app/                    # App Router pages
    page.tsx              # Tonight (bars list)
    bars/[id]/page.tsx    # Bar detail (4 tabs)
    deals/ feed/ profile/ login/ signup/ manage/ admin/
  components/             # UI (BarCard, WaitPanels, VibeCard, QuickPostModal, admin/*)
  lib/
    store/live.ts         # Supabase implementation of the DataStore interface
    store/demo.ts         # Demo Mode implementation (localStorage)
    supabase/             # browser, server and proxy (session refresh) clients
    metrics.ts            # crowd average, mismatch, activity score
    time.ts               # Athens-time helpers (open now, "tonight" rolls over at 4 AM)
  data/seed-source.json   # ✏️ edit venue seed data here
  data/seed.json          # generated (used by Demo Mode)
  proxy.ts                # refreshes the Supabase auth cookie (Next 16's renamed middleware)
supabase/schema.sql       # one idempotent file: tables, RLS, storage, seed
scripts/build-seed-sql.mjs
```

To change the seed data, edit `src/data/seed-source.json`, then run `npm run seed:sql`. That regenerates both `src/data/seed.json` (Demo Mode) and the seed section of `supabase/schema.sql`, so the two never drift apart.

Wait buckets map to numeric midpoints: No Wait → 0, 5–10 → 7.5, 15–20 → 17.5, 30–45 → 37.5, 45+ → 55.

---

## 7. ⚠️ About the seed data

The 19 venues are real Athens, OH bar names. **Their street addresses, hours, deals, prices, events, menus and posts are realistic placeholders written for this class project. They have not been verified** against the businesses. Addresses are approximate Court Street / Union Street / State Street locations. Please confirm details with each venue, or edit them in Platform Admin, before showing the app to real users. Phone numbers in the demo accounts use the fictional 555 range.

---

## 8. Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build (type-checks too) |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript only |
| `npm run seed:sql` | Regenerate seed JSON + SQL from `seed-source.json` |
