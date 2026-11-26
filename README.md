# Leads CRM

A simple, fast CRM for tracking B2B leads across several projects. Free to run: Supabase (database + logins), Vercel (hosting), Resend (reminder email).

> This README grows with each build step. Deployment, email, import/export and backups are added in later steps.

## What you need

- A free **Supabase** account (database and logins)
- **Node.js** (LTS) on your computer, only to set up the database and run the app locally

## 1. Create the Supabase project

1. Go to **supabase.com** → **Start your project** → sign up.
2. **New project** → name it, create a strong **database password** (save it in your password manager).
3. **Region: Southeast Asia (Singapore)**, plan **Free** → **Create**.

## 2. Lock down sign-ups and set the web address

1. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up" → **Save**. Nobody can create an account on their own; only the Admin adds people.
2. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000` (change to your Vercel address after deploying).
   - **Redirect URLs** → **Add URL**: `http://localhost:3000/**` (add `https://YOUR-APP.vercel.app/**` after deploying).

3. **Authentication → Emails → Reset Password** (template): so reset links work even when you open the email on a different device (e.g. requested on the laptop, opened on the phone), replace the link in the message body with:

   ```
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account
   ```

   For example the line `<p><a href="{{ .ConfirmationURL }}">Reset Password</a></p>` becomes
   `<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account">Reset Password</a></p>` → **Save**.

## 3. Create your own login (you become the Admin)

**Authentication → Users → Add user → Create new user**: your email + a password, tick **Auto Confirm User** → **Create user**.
The very first account becomes the **Admin** automatically.

## 4. Paste your keys into `.env.local`

In the project folder, copy `.env.example` to `.env.local` (already done if someone set this up for you) and open it in Notepad:

```powershell
notepad "$HOME\Documents\b2b-crm\.env.local"
```

| Line | Where to find it in Supabase |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **Project Settings → Data API → Project URL** (just `https://xxxx.supabase.co`, nothing after it) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Project Settings → API Keys → Publishable key** (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | Same page → **Secret keys** (`sb_secret_…`). Full access: never share it. |
| `DATABASE_URL` | **Connect** (top bar) → **Connection String** → Method **Session pooler** → copy, and put your database password where it says `[YOUR-PASSWORD]` |

Forgot the database password? **Project Settings → Database → Reset database password** → **Generate a password** (letters and numbers only avoids formatting problems), then update `DATABASE_URL`.

## 5. Set up the database

In PowerShell, inside the project folder:

```powershell
npm install
```

```powershell
npm run db:migrate
```

This creates all tables, security rules and automatic history. It is safe to run again; it only applies what's new.

To check that the security rules work (creates temporary test users, then deletes them):

```powershell
npm run test:security
```

## 6. Run it on your computer

```powershell
npm run dev
```

Open http://localhost:3000 and log in.

## Adding and removing teammates

Open **Team** (Admin only):

- **Add a teammate**: name, email, a temporary password (or click **Generate**), role, and the projects they may see. Share the email and password with them privately; they can change the password under **Account**.
- **Remove access**: they are logged out on their next click and can't log in again. Their leads and history stay. **Give access** restores them.
- **Set new password**: for a teammate who forgot theirs. (The "Forgot password?" email only reaches addresses in your own Supabase account, so for teammates the Admin resets it.)

Roles: **Admin** sees and manages everything. **Member** sees all leads in the projects they were added to, can add and edit leads and notes, but can't delete leads or change settings.

If you add someone directly in the Supabase dashboard instead, they appear in **Team** as "No access" until you click **Give access**.

## How the data is protected

- Every table has Row Level Security: logged-out visitors get nothing, members only see their projects, removed people see nothing even if still logged in.
- The database itself enforces: a reason is required to move a lead to Lost; the activity history is written automatically and can't be edited; each project keeps at least one Won and one Lost stage; a lead's owner must have access to its project.
