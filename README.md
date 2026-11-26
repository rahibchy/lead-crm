# Leads CRM

A simple, fast CRM for tracking B2B leads across several projects. It runs on free plans: **Supabase** (database and logins), **Vercel** (hosting) and **Resend** (the daily reminder email).

Every lead has an **owner**, a **stage**, a **next step with a date**, and a **full history**.

---

## Contents

1. [What you get](#what-you-get)
2. [One-time setup (on your computer)](#1-one-time-setup-on-your-computer)
3. [Supabase: database and logins](#2-supabase-database-and-logins)
4. [Resend: the daily email](#3-resend-the-daily-email)
5. [Put it online with Vercel](#4-put-it-online-with-vercel)
6. [Turn on the 08:00 daily email](#5-turn-on-the-0800-daily-email)
7. [Adding and removing teammates](#adding-and-removing-teammates)
8. [Everyday use](#everyday-use)
9. [Importing and exporting (and backups)](#importing-and-exporting-and-backups)
10. [Demo data](#demo-data)
11. [Free-plan limits and how to handle them](#free-plan-limits-and-how-to-handle-them)
12. [Email: switching to Gmail or your own domain later](#email-switching-to-gmail-or-your-own-domain-later)
13. [Password resets](#password-resets)
14. [For developers](#for-developers)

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
- **+ Lead** button on every page (or press **N** on a keyboard). Only company name and stage are required.
- **Settings**: rename, reorder, add and delete stages; add custom fields (text, number, date, dropdown); change the currency (BDT by default).

## 1. One-time setup (on your computer)

You only need this to set up the database and to deploy. Daily use is in the browser.

1. Install **Node.js LTS** from https://nodejs.org (or in PowerShell: `winget install OpenJS.NodeJS.LTS`).
2. Open PowerShell in the project folder and install the project's packages:
   ```powershell
   cd "$HOME\Documents\b2b-crm"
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
   - **Site URL**: `http://localhost:3000` for now. After deploying, change it to your Vercel address.
   - **Redirect URLs** → **Add URL**: `http://localhost:3000/**`. After deploying, also add `https://YOUR-APP.vercel.app/**`.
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

1. Go to **resend.com** and sign up **with the same email you use to log into the CRM**. Without your own domain, Resend only delivers to the address you signed up with.
2. **API Keys → Create API Key**: name it `crm`, choose permission **Sending access**, and copy the key (`re_…`).
3. In `.env.local`, set `RESEND_API_KEY=re_…`. Keep `EMAIL_FROM=Leads CRM <onboarding@resend.dev>` and `DIGEST_RECIPIENTS=admins`.
4. `CRON_SECRET` is a random password that protects the digest link. Any long random string works. Generate one with:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
   ```
5. Test it: log in, go to **Settings → Team → Send digest now**. You get an email if any of your leads have a follow-up due today or overdue.

## 4. Put it online with Vercel

1. Go to **vercel.com** → **Sign Up** (Hobby, free).
2. In PowerShell, in the project folder, log in to Vercel. A browser window opens; approve it.
   ```powershell
   npx vercel login
   ```
3. Create the project and deploy a first version. Accept the defaults; the project name becomes part of your address.
   ```powershell
   npx vercel link
   ```
4. Add your settings to Vercel. Run the command for each line below, and paste the value from `.env.local` when it asks. Choose **Production** (and Preview if offered).
   ```powershell
   npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
   ```
   Repeat for: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `DIGEST_RECIPIENTS`, `CRON_SECRET`, and `NEXT_PUBLIC_SITE_URL` (your Vercel address, e.g. `https://your-app.vercel.app`). `DATABASE_URL` is **not** needed on Vercel.
5. Deploy:
   ```powershell
   npx vercel deploy --prod
   ```
6. In Supabase, **Authentication → URL Configuration**: set **Site URL** to your Vercel address, and add `https://YOUR-APP.vercel.app/**` to **Redirect URLs**.

The app runs in Vercel's Singapore region (`vercel.json`), next to your Singapore database, which keeps pages fast. To publish a change later, run `npx vercel deploy --prod` again.

## 5. Turn on the 08:00 daily email

Supabase's built-in scheduler calls the app every day at **08:00 Asia/Dhaka** (02:00 UTC). Tell it your address once:

```powershell
npm run cron:setup -- https://YOUR-APP.vercel.app --run-now
```

`--run-now` also sends one test run straight away and prints the result. The address and secret are stored encrypted in Supabase Vault, not in the code. Vercel also calls the same link daily at 08:05 as a backup. Nobody gets two emails on the same day.

## Adding and removing teammates

Go to **Settings → Team** (Admin only).

- **Add a teammate**: enter their name, email and a temporary password (or click **Generate**), then pick a role and the projects they can see. Send them the web address, email and password privately; they can change the password under **My account**.
- **Remove access**: they are logged out on their next click and can't log in again. Their leads and history stay. **Give access** restores them.
- **Set new password**: for a teammate who forgot theirs (see [Password resets](#password-resets)).
- **Roles**: an **Admin** sees and manages everything. A **Member** sees all leads in the projects you add them to, and can add and edit leads and notes. A member can't delete leads or change settings.
- If you add someone directly in the Supabase dashboard, they appear in Team as "No access" until you click **Give access**.

## Everyday use

- **Add a lead**: tap **+ Lead**, type the company, pick a stage, and click **Add lead**. More fields are under "More details". If a lead with the same company name or email already exists, you'll see a warning.
- **Move a lead**: drag it on the board, use the picker under the card on a phone, or change **Stage** on the lead page.
- **Lost**: you'll be asked for a reason. **Revive** on the lead page brings it back.
- **Follow-ups**: set **Next follow-up date** and **Next step** on the lead. **Home** shows what's overdue and due today. Use **Tomorrow**, **+3 days**, **Next week** or **Pick date** to reschedule in one tap.
- **My leads**: there's a toggle on the board, list, dashboard and Home.

## Importing and exporting (and backups)

- **Import**: go to **Leads → Import** and upload a `.csv`, `.xlsx` or `.xls` file whose first row has column names. Match each column to a CRM field; the app guesses most of them. Then check the preview and click **Import**.
  - Stage names are matched to your stages. Unknown ones go to the stage you choose.
  - The owner can be an email or a name; if it isn't found, you become the owner.
  - Dates can be `2026-11-26`, `26/11/2026` or real Excel dates.
  - Lost rows without a reason are marked "Imported as lost (no reason given)".
  - Try `samples/sample-leads.xlsx` (20 rows).
- **Export**: **Leads → Export CSV** saves exactly what the list shows (current search, filters and sort). The file opens directly in Excel: Bangla text, ৳ and phone numbers come through correctly.
- **Backups**: once a week (or before big changes), open each project's **Leads** page, clear the filters, and click **Export CSV**. Keep the files in Google Drive or OneDrive. The free Supabase plan has **no automatic backups**.

## Demo data

```powershell
npm run seed
```
This adds a **Demo project** with 10 sample leads across all stages.

```powershell
npm run seed:remove
```
This deletes every demo project and its leads and history. Your real projects aren't touched.

## Free-plan limits and how to handle them

| Service | Limit | What it means and what to do |
|---|---|---|
| **Supabase** | **Pauses after about 7 days with no activity**; 500 MB database; no automatic backups | The 08:00 daily job counts as activity, so the project normally never pauses. If it does pause (e.g. the daily job was off), you get an email: open supabase.com → your project → **Restore**, which takes a few minutes and keeps your data. 500 MB is room for hundreds of thousands of leads. Export CSV weekly as a backup. |
| **Resend** | **100 emails per day, 3,000 per month**; without a domain, only to your own address | One digest per person per day is far below the limit. If you hit it, emails for that day are skipped (the app shows the error) and go out normally the next day. To email teammates, verify a domain (below). |
| **Vercel (Hobby)** | Personal, non-commercial use; 100 GB bandwidth per month; cron at most once a day | Plenty for a small team. If Vercel asks you to upgrade for commercial use, the paid plan is optional. The app also runs on any Node.js host. |
| **Supabase email** | The built-in sender only emails your own Supabase account address, a few times an hour | That's why teammates get passwords from the Admin instead of invite or reset emails. Fixed by custom SMTP (below). |

## Email: switching to Gmail or your own domain later

**Option A: your own domain with Resend (recommended).** You need a domain you control.

1. In Resend, go to **Domains → Add domain**, and add the DNS records it shows wherever your domain is managed. Wait until it says **Verified**.
2. In Vercel (and `.env.local`): set `EMAIL_FROM=Leads CRM <crm@yourdomain.com>` and `DIGEST_RECIPIENTS=all`, then redeploy. Every teammate now gets their own digest.
3. Optional, for invite and reset emails: in Supabase, go to **Project Settings → Authentication → SMTP Settings → Enable custom SMTP**. Use host `smtp.resend.com`, port `465`, user `resend`, your Resend API key as the password, and sender `crm@yourdomain.com`.

**Option B: Gmail (free, no domain needed).** Gmail allows about 500 emails a day.

1. Turn on 2-Step Verification on the Google account, then create an **App password** at https://myaccount.google.com/apppasswords.
2. In Vercel (and `.env.local`), add:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=you@gmail.com
   SMTP_PASSWORD=the 16-letter app password
   EMAIL_FROM=Leads CRM <you@gmail.com>
   DIGEST_RECIPIENTS=all
   ```
   When `SMTP_HOST` is set, the app sends through it instead of Resend. Redeploy.
3. The same Gmail details can go into Supabase's **custom SMTP** settings for reset emails.

## Password resets

- **You (workspace owner)**: on the login page, click **Forgot password?**. Open the email link **on the same device and in the same browser** where you asked for it. Supabase's default email uses a one-time link tied to that browser.
- **Teammates**: Supabase's built-in sender won't email them, so the **Admin sets a new password** under **Settings → Team → Set new password**.
- **Later, once you have custom SMTP** (see the email section above), Supabase lets you edit the email template. Go to **Authentication → Emails → Reset Password** and change the link to:
  ```
  {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account
  ```
  Reset links then work on any device, and teammates can reset their own passwords. The app already supports this link.

## For developers

- **Stack**: Next.js 16 (App Router, TypeScript, Tailwind 4), Supabase (Postgres with Row Level Security on every table), dnd-kit, SheetJS.
- **Database**: `supabase/migrations/*.sql`, applied in order by `npm run db:migrate`, which records what's applied in `internal.migrations`. Rules the database itself enforces:
  - row security on every table;
  - Lost needs a reason;
  - the timeline is written by triggers;
  - each project keeps at least one Won and one Lost stage;
  - a lead's owner must have access to its project.
- **Scripts**:
  - `npm run test:security`: security and rules checks against the real database.
  - `npm run seed` / `npm run seed:remove`: add or remove the demo project.
  - `npm run cron:setup -- <url>`: point the daily job at your deployed address.
  - `npm run sample:xlsx`: rebuild the sample import file.
- **Time zone**: "today" is always calculated in the workspace time zone (Asia/Dhaka), never the server's.
