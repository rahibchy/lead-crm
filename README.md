# Trellis: lead CRM

[![CI](https://github.com/rahibchy/lead-crm/actions/workflows/ci.yml/badge.svg)](https://github.com/rahibchy/lead-crm/actions/workflows/ci.yml)

A CRM I built in November 2026 for a need that came up at work. We are piloting it with new demo requests. It gives every B2B lead an owner, a stage, a dated next step and a full history.

![Dashboard with demo data: lead count, open pipeline, won value, win rate, leads per stage and lost reasons](docs/dashboard.jpg)

| Board | Lead | Home |
|---|---|---|
| [![Board with demo leads in columns by stage](docs/board.jpg)](docs/board.jpg) | [![One demo lead with its details and activity history](docs/lead.jpg)](docs/lead.jpg) | [![Home page with overdue and due-today demo follow-ups](docs/home.jpg)](docs/home.jpg) |
| Leads by stage; the Lost column scrolls in from the right. | One lead, with its details and history. | Follow-ups that are overdue or due today. |

<sub>All screenshots show demo data: the companies and people are made up. The live app is internal, so there is no public link.</sub>

| | |
|---|---|
| **Problem** | A small sales and business development team needed one place to track leads, owners, stages and follow-ups across several products. |
| **What it does** | Shows each person what to follow up today, keeps a history of every lead, and reports pipeline value and win rate for each product. |
| **Build or buy** | Weighed against paid CRMs, then built on the free plans of Supabase, Cloudflare and Resend, with stages and fields the team can change itself. |
| **My role** | Rahib Mabsur Chowdhury, product owner and builder: requirements, data model, interface, deployment and the team's operating guide. |

## Key features

- **Home:** overdue and due-today follow-ups, rescheduled in one tap.
- **Board and list:** drag leads between stages, or search, filter, sort and export to CSV.
- **Lead history:** changes are logged with who and when. Moving a lead to Lost needs a reason, and Revive brings it back.
- **Projects:** each product has its own leads, stages and custom fields.
- **Dashboard:** leads and value per stage, open pipeline, won value and win rate.
- **Import:** CSV or Excel, with column matching, local dates and amounts (`26/11/2026`, `Tk. 5,000`, `50,000/-`) and a preview before anything is saved.
- **Daily email:** overdue and due-today follow-ups at 08:00, with a retry at 08:10. Whoever runs the app chooses who gets it: admins only (the default) or everyone on the team. Emailing everyone needs a [sending domain or SMTP account](docs/OPERATIONS.md#email-switching-to-gmail-or-your-own-domain-later).
- **Team access:** Admin and Member roles, access per project, and removal that takes effect on the next click.

## How it works

```text
Browser -- pages --------------> Next.js 16 on Cloudflare Workers (Singapore) --> Supabase
Browser -- lead edits, imports -----------------------------------------------> Supabase

Supabase Postgres: Row Level Security on every table, triggers that write the lead history,
                   and a scheduler that starts the daily email (Worker --> Resend)
```

- **The database enforces the rules.** Row Level Security decides who sees what, so the browser can save leads directly and safely. Postgres also checks that a Lost lead has a reason, that each project keeps a Won and a Lost stage, and that an owner has access to the project.
- **Secrets stay out of the build.** The deploy script scans the finished bundle and stops if it finds a secret.
- **The email is recorded only after it is sent.** The 08:10 run then reaches anyone the first run missed. In the rare case that a run is cut off between sending and recording, someone could get it twice. That was chosen over missing a day.
- **"Today" means today in Dhaka**, the team's time zone, never the server's.

**Built with** Next.js, TypeScript, Tailwind CSS, Supabase (Postgres, Auth, pg_cron, Vault), Cloudflare Workers through OpenNext, Resend, dnd-kit and SheetJS.

## Tested results

From the [acceptance report](docs/ACCEPTANCE.md), run on the live site on 26 November 2026:

| Check | Result |
|---|---|
| Acceptance tests | 11 of 11 passed |
| Automated security and rule checks on the live database | 45 of 45 passed |
| Board with 200 leads | loaded 3 of 3 times, 0.18 to 0.29 s server time |
| Requests over Cloudflare's free limit of 10 ms CPU | about 206 of 212; Cloudflare refused 2 of them |

The last row is the main trade-off of free hosting. Pages normally use 25 to 120 ms, which Cloudflare mostly tolerates. Both refusals came in one fast burst, and a reload worked. The fix, if it becomes regular, is the $5 a month plan.

## Run it locally

You need Node.js 22.18 or later and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/rahibchy/lead-crm.git
cd lead-crm
npm install
cp .env.example .env.local
```

1. In Supabase, go to **Authentication → Users → Add user** and create your login. The first user becomes the admin.
2. Fill in the Supabase values in `.env.local`. The [operations guide](docs/OPERATIONS.md#2-supabase-database-and-logins) shows where to find each one. The email settings are only needed for the daily email.
3. Then run:

```bash
npm run db:migrate    # create tables and security rules
npm run seed          # optional: a demo project with 20 made-up leads
npm run dev           # http://localhost:3000
```

`npm run lint`, `npm run typecheck` and `npm test` run in CI. `npm run test:security` runs the security checks against your own database, with temporary users that it deletes afterwards.

## Project structure

```text
app/                   pages: home, board, leads, import, dashboard, settings, login
components/            interface components
lib/                   data access, import, dates, daily email
supabase/migrations/   tables, security rules and triggers
scripts/               migrate, seed, security checks, build and deploy
samples/               a spreadsheet for trying the import
docs/                  operations guide, acceptance report, screenshots
```

## Limitations

- On free hosting, a page can occasionally be refused during a burst of heavy use.
- The free Supabase plan has no automatic backups. The full backup is a manual `pg_dump` ([how](docs/OPERATIONS.md#importing-and-exporting-and-backups)); the CSV export leaves out notes and history.
- Lead lists are loaded whole. This was tested with 200 leads, about two years of volume for this team.
- There are no automated interface tests. CI covers linting, types and a few tests of the import, export, redirect and email logic.
