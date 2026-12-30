# Trellis: setup and operations guide

Written for the team that runs Trellis day to day. For what the product is and why it was built, see the [README](../README.md).

## Contents

1. [What you get](#what-you-get)
2. [One-time setup (on your computer)](#1-one-time-setup-on-your-computer)
3. [Supabase: database and logins](#2-supabase-database-and-logins)
4. [Resend: the daily email](#3-resend-the-daily-email)
5. [Put it online with Cloudflare](#4-put-it-online-with-cloudflare)
6. [The 08:00 daily email](#5-the-0800-daily-email)
7. [If you see "Error 1102"](#if-you-see-error-1102)
8. [Adding and removing teammates](#adding-and-removing-teammates)
9. [Everyday use](#everyday-use)
10. [Importing and exporting (and backups)](#importing-and-exporting-and-backups)
11. [Demo data](#demo-data)
12. [Free-plan limits and how to handle them](#free-plan-limits-and-how-to-handle-them)
13. [Email: switching to Gmail or your own domain later](#email-switching-to-gmail-or-your-own-domain-later)
14. [Password resets](#password-resets)
15. [For developers](#for-developers)

---

## What you get

- **Projects**: each product or project has its own leads, pipeline stages and custom fields. Switch between them in the top bar.
- **Board**: drag leads between stages on a computer. On a phone, use the "Move to" picker under each card.
- **List**: search, filters (stage, owner, follow-up, tag, source, custom fields), sorting, **Export CSV**.
- **Lead page**: all details, the stage, notes, and a timeline that records every change with who and when.
- **Lost and Revive**: moving a lead to Lost asks for a reason. **Revive** brings it back to any stage. Both are logged.
- **Home**: your overdue and today's follow-ups, with one-tap rescheduling.
- **Daily digest email** at 08:00 Dhaka time.
- **Dashboard**: leads and value per stage, open pipeline, won value, win rate.
- **+ Lead** button on Home, the board and the leads list, or press **N** on any page. Only company name and stage are required.
- **Settings**: rename, reorder, add and delete stages; add custom fields (text, number, date, dropdown); change the currency (BDT by default).

## 1. One-time setup (on your computer)

You only need this to set up the database and to publish changes. Daily use is in the browser.

1. Install **Node.js LTS** from https://nodejs.org (or in PowerShell: `winget install OpenJS.NodeJS.LTS`).
2. Open PowerShell in the project folder and install the project's packages:
   ```powershell
   cd lead-crm
   ```
   ```powershell
   npm install
   ```
3. Copy `.env.example` to `.env.local`. This is your private settings file: never share it, and git never uploads it.
   ```powershell
   Copy-Item .env.example .env.local
   ```

## 2. Supabase: database and logins

1. Go to **supabase.com** → **Start your project** → sign up.
2. Click **New project**. Choose a name and create a strong **database password** (save it in your password manager). Set **Region: Southeast Asia (Singapore)** and **Plan: Free**, then **Create**.
3. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up" → **Save**. Only the Admin adds people.
4. **Authentication → URL Configuration**:
   - **Site URL**: `https://your-app.your-subdomain.workers.dev`
   - **Redirect URLs**: `https://your-app.your-subdomain.workers.dev/**` and `http://localhost:3000/**` (the second one is for running it on your computer).
5. **Create your own login**: **Authentication → Users → Add user → Create new user**. Enter your email and a password, tick **Auto Confirm User**, then click **Create user**. The first account becomes the **Admin** automatically.
6. Paste these into `.env.local` (`notepad .env.local`), with nothing after the `=` except the value:

   | Line | Where to find it |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | **Project Settings → Data API → Project URL**. Just `https://xxxx.supabase.co`, with nothing after it. |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Project Settings → API Keys → Publishable key** (`sb_publishable_…`) |
   | `SUPABASE_SECRET_KEY` | Same page → **Secret keys** (`sb_secret_…`). Full access to the database: never share it. |
   | `DATABASE_URL` | **Connect** (top bar) → **Connection String** → Method **Session pooler**. Copy it and replace `[YOUR-PASSWORD]` with your database password. |

   Forgot the database password? Go to **Project Settings → Database → Reset database password → Generate a password**, then update `DATABASE_URL`.
7. Create the tables and security rules:
   ```powershell
   npm run db:migrate
   ```
8. Optional: check that the security rules work. This creates temporary test users, runs about 45 checks, then deletes them.
   ```powershell
   npm run test:security
   ```
9. Try it locally:
   ```powershell
   npm run dev
   ```
   Then open http://localhost:3000.

## 3. Resend: the daily email

1. Go to **resend.com** and sign up **with the same email you use to log into Trellis**. Without your own domain, Resend only delivers to the address you signed up with.
2. **API Keys → Create API Key**: name it `crm`, choose permission **Sending access**, and copy the key (`re_…`).
3. In `.env.local`, set `RESEND_API_KEY=re_…`. `CRON_SECRET` is a random password that protects the digest link; any long random string works. Generate one with:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
   ```

## 4. Put it online with Cloudflare

Trellis runs on **Cloudflare Workers**, pinned next to your database in Singapore (`wrangler.jsonc`). The free plan allows business use.

**First time only:**
1. Create a free account at **dash.cloudflare.com** (no card needed).
2. In PowerShell, in the project folder, log in. A browser page opens; click **Allow**.
   ```powershell
   npx wrangler login
   ```
3. Copy the three secrets from `.env.local` to Cloudflare. They're sent encrypted and never printed.
   ```powershell
   npm run cf:secrets
   ```

**Every time you publish a change**: if the change adds a file in `supabase/migrations`, run `npm run db:migrate` first. Then run both of these, one after the other:
```powershell
npm run cf:build -- https://your-app.your-subdomain.workers.dev
```
```powershell
npm run cf:deploy
```

`cf:build` sets your private settings files aside while it builds, then **refuses to continue if any secret ended up in the bundle**. Only the Supabase address, the publishable key and the site address are built in.

## 5. The 08:00 daily email

Supabase's built-in scheduler calls Trellis every day at **08:00 Asia/Dhaka** (02:00 UTC) and again at **08:10** as a retry. A digest is recorded only after it was actually sent, so the retry emails the people the 08:00 run missed (for example if Cloudflare refused that request). The one exception: if a run is cut off between sending and recording, that person could get it twice. Each email lists up to 15 overdue and 15 due-today follow-ups, with a link to the rest. Its address and secret are stored encrypted in Supabase Vault. If the address ever changes, run:

```powershell
npm run cf:build -- https://NEW-ADDRESS
```
```powershell
npm run cf:deploy
```
```powershell
npm run cron:setup -- https://NEW-ADDRESS --run-now
```

To test it any time: **Settings → Team → Send digest now**.

## If you see "Error 1102"

Trellis runs on Cloudflare's **free Workers plan**, which allows **10 ms of processing per page view**. Trellis normally uses 25–120 ms per page. Cloudflare tolerates most overruns, but during a burst of heavy use it can refuse a page with an error screen saying **"Error 1102: Worker exceeded resource limits"** (inside the app it may just show **"This page couldn't load"**). In live testing (about 210 requests, almost all over 10 ms), Cloudflare refused 2 requests: one page (the 200-lead list) and its tab-icon request, both in the same second during a deliberately fast burst. A reload worked straight away. The 08:00 email has its own retry at 08:10.

**If it happens once in a while:** reload the page. Nothing is lost; saving a lead never goes through this limit.

**If it starts happening regularly, upgrade to Workers Paid ($5 a month):**
1. Go to **dash.cloudflare.com** → **Workers & Pages** → **Plans** (or click **Upgrade**).
2. Choose **Workers Paid**, add a payment method, and confirm.

That's all. No code or settings change, and the address stays the same. The paid plan allows 30 seconds of processing per page and includes 30 million CPU-milliseconds a month, roughly 200,000–1,000,000 Trellis page views. To see how often the limit is hit, open **Workers & Pages → trellis → Logs** in Cloudflare and look for the outcome "Exceeded CPU".

## Adding and removing teammates

Go to **Settings → Team** (Admin only).

- **Add a teammate**: enter their name, email and a temporary password (or click **Generate**), then pick a role and the projects they can see. Send them the web address, email and password privately; they can change the password under **My account**.
- **Remove access**: they are logged out on their next click and can't log in again. Their leads and history stay. **Give access** restores them. Their leads also stay in their name and nobody gets reminders for them, so set a new **Owner** on those leads.
- **Set new password**: for a teammate who forgot theirs (see [Password resets](#password-resets)).
- **Roles**: an **Admin** sees and manages everything. A **Member** sees all leads in the projects you add them to, and can add and edit leads and notes. A member can't delete leads or change settings.
- If you add someone directly in the Supabase dashboard, they appear in Team as "No access" until you click **Give access**.

## Everyday use

- **Add a lead**: tap **+ Lead**, type the company, pick a stage, and click **Add lead**. More fields are under "More details". If a lead with the same company name or email already exists, you'll see a warning.
- **Move a lead**: drag it on the board, use the picker under the card on a phone, or change **Stage** on the lead page.
- **Lost**: you'll be asked for a reason, and the follow-up date is cleared so the lead stops showing as overdue. **Revive** on the lead page brings it back.
- **Follow-ups**: set **Next follow-up date** and **Next step** on the lead. **Home** shows what's overdue and due today. Use **Tomorrow**, **+3 days**, **Next week** or **Pick date** to reschedule in one tap.
- **My leads**: there's a toggle on the board, list, dashboard and Home.

## Importing and exporting (and backups)

- **Import**: go to **Leads → Import** and upload a `.csv`, `.xlsx` or `.xls` file whose first row has column names. Match each column to a field; Trellis guesses most of them. Then check the preview and click **Import**.
  - Stage names are matched to your stages. Unknown ones go to the stage you choose.
  - The owner can be an email or a name; if it isn't found, you become the owner.
  - Dates can be `2026-11-26`, `26/11/2026` or real Excel dates.
  - Amounts like `Tk. 5,000` or `50,000/-` are understood.
  - Up to 2,000 rows per file. All rows are saved together: if the database refuses one, nothing is imported.
  - Lost rows without a reason are marked "Imported as lost (no reason given)".
  - Try `samples/sample-leads.xlsx` (20 made-up rows). Its follow-up dates count from the day the file was built; `npm run sample:xlsx` rebuilds it with fresh dates. One unknown stage and one Lost row without a reason are there on purpose, to show the warnings.
- **Export**: **Leads → Export CSV** saves exactly what the list shows (current search, filters and sort). The file opens directly in Excel: Bangla text, ৳ and phone numbers come through correctly.
- **Backups**: the free Supabase plan has **no automatic backups**, so make your own once a week (or before big changes).
  - **The full backup** is a database dump: leads, notes, timeline, stages and settings. You need the PostgreSQL command-line tools (`pg_dump`), the same major version as your database or newer (Supabase shows it under **Project Settings → Infrastructure**). Use the `DATABASE_URL` value from `.env.local`:
    ```powershell
    pg_dump 'PASTE-DATABASE_URL-HERE' --schema=public --format=custom --file="$HOME\Documents\trellis-public.dump"
    ```
    ```powershell
    pg_dump 'PASTE-DATABASE_URL-HERE' --data-only --table=auth.users --file="$HOME\Documents\trellis-logins.sql"
    ```
    The first file is the CRM's data, the second the logins it points to. Both are saved to your Documents folder and hold customer or account data: move them somewhere private (for example a private Google Drive or OneDrive folder), and never into the project folder. These commands and a restore from them have not been tested yet, so try a restore into a spare Supabase project before you rely on them.
  - **Export CSV** (each project's **Leads** page, filters cleared) is a readable copy of the lead list only. It has **no notes and no timeline**, so it is not a full backup.

## Demo data

```powershell
npm run seed
```
This adds a **Demo project** with 20 made-up leads across all stages, each with a dated history. Dates are set relative to the day you run it.

The demo leads belong to the first admin, so their due follow-ups also appear in that person's daily email until you remove them.

```powershell
npm run seed:remove
```
This deletes every demo project and its leads and history. Your real projects aren't touched.

## Free-plan limits and how to handle them

| Service | Limit | What it means and what to do |
|---|---|---|
| **Cloudflare Workers (Free)** | **10 ms CPU per request**; 100,000 requests a day | Trellis uses 25–120 ms per page, so Cloudflare may occasionally refuse a page with **Error 1102**. A reload usually fixes it. If it becomes regular, upgrade to Workers Paid at $5/month (see [If you see "Error 1102"](#if-you-see-error-1102)). 100,000 requests a day is far more than a small team uses. |
| **Supabase** | **Pauses after about 7 days with no activity**; 500 MB database; no automatic backups | The 08:00 daily job counts as activity, so the project normally never pauses. If it does pause, you get an email: open supabase.com → your project → **Restore**, which takes a few minutes and keeps your data. 500 MB is room for hundreds of thousands of leads. Make your own [backup](#importing-and-exporting-and-backups) weekly. |
| **Resend** | **100 emails per day, 3,000 per month**; without a domain, only to your own address | One digest per person per day is far below the limit. If you hit it, that day's emails are skipped and go out normally the next day. To email teammates, verify a domain (below). |
| **Supabase email** | The built-in sender only emails your own Supabase account address, a few times an hour | That's why teammates get passwords from the Admin instead of invite or reset emails. Fixed by custom SMTP (below). |

## Email: switching to Gmail or your own domain later

**Option A: your own domain with Resend (recommended).** You need a domain you control.

1. In Resend, go to **Domains → Add domain**, and add the DNS records it shows wherever your domain is managed. Wait until it says **Verified**.
2. In `wrangler.jsonc`, set `"EMAIL_FROM": "Trellis <crm@yourdomain.com>"` and `"DIGEST_RECIPIENTS": "all"`, then publish (`cf:build` and `cf:deploy`). Every teammate now gets their own digest.
3. Optional, for invite and reset emails: in Supabase, go to **Project Settings → Authentication → SMTP Settings → Enable custom SMTP**. Use host `smtp.resend.com`, port `465`, user `resend`, your Resend API key as the password, and sender `crm@yourdomain.com`.

**Option B: Gmail (free, no domain).** Trellis can send the **digest** through Gmail by setting `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASSWORD` (an app password) and `EMAIL_FROM` with `DIGEST_RECIPIENTS=all`. This route **has not been tested on Cloudflare Workers**, so after switching, press **Settings → Team → Send digest now** and check it arrives. If it doesn't, stay on Resend. Gmail also works for Supabase's **reset emails**:

1. Turn on 2-Step Verification on the Google account and create an **App password** at https://myaccount.google.com/apppasswords.
2. In Supabase → **Project Settings → Authentication → SMTP Settings → Enable custom SMTP**: host `smtp.gmail.com`, port `465`, user your Gmail address, password the 16-letter app password.

## Password resets

- **You (workspace owner)**: on the login page, click **Forgot password?**. Open the email link **on the same device and in the same browser** where you asked for it. Supabase's default email uses a one-time link tied to that browser.
- **Teammates**: Supabase's built-in sender won't email them, so the **Admin sets a new password** under **Settings → Team → Set new password**.
- **Later, once you have custom SMTP** (see above), Supabase lets you edit the email template. Go to **Authentication → Emails → Reset Password** and change the link to:
  ```
  {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account
  ```
  Reset links then work on any device, and teammates can reset their own passwords. Trellis already supports this link.

## For developers

- **Stack**: Next.js 16 (App Router, TypeScript, Tailwind 4) on Cloudflare Workers via `@opennextjs/cloudflare`; Supabase (Postgres with Row Level Security on every table); dnd-kit; SheetJS.
- **Design**: "Operate" design tokens in `app/globals.css` (sage canvas, Moss as the single filled action, Inter and IBM Plex Mono). The logo is in `components/logo.tsx` and `app/icon.svg`; `npm run icons` rebuilds the PNGs.
- **Workers notes**:
  - Cache Components / PPR are **off** because they hang on Workers.
  - Links don't prefetch (`components/link.tsx`), since each prefetch is a full server render.
  - `favicon.ico` is a static file so it never runs the app.
- **Database**: `supabase/migrations/*.sql`, applied in order by `npm run db:migrate`, which records what's applied in `internal.migrations`. Rules the database itself enforces:
  - row security on every table;
  - Lost needs a reason;
  - the timeline is written by triggers;
  - each project keeps at least one Won and one Lost stage;
  - a lead's owner must have access to its project;
  - only valid time zones can be saved.
- **Scripts**:
  - `test:security`: security and rules checks against the real database.
  - `seed` / `seed:remove`: add or remove the demo project.
  - `cf:build -- <url>`, `cf:deploy`, `cf:secrets`: build, publish and copy secrets to Cloudflare.
  - `cron:setup -- <url>`: point the daily job at the live address.
  - `icons`: rebuild the logo PNGs.
  - `sample:xlsx`: rebuild the sample import file.
- **Time zone**: "today" is always calculated in the workspace time zone (Asia/Dhaka), never the server's.
