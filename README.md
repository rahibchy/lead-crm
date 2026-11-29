# Trellis: lead CRM

[![CI](https://github.com/rahibchy/lead-crm/actions/workflows/ci.yml/badge.svg)](https://github.com/rahibchy/lead-crm/actions/workflows/ci.yml)

An internal CRM for tracking B2B leads across several products. Every lead has an owner, a stage, a dated next step and a full history, and each teammate gets a morning email of overdue and due-today follow-ups. Launched in November 2026 and used by an internal sales and business development team.

| Home: today's follow-ups | Dashboard |
|---|---|
| ![Home](docs/home.jpg) | ![Dashboard](docs/dashboard.jpg) |

<sub>Screenshots use demo data.</sub>

| | |
|---|---|
| **Problem** | A small sales and business development team needed one place to track leads, owners, stages and follow-ups across several products. |
| **Decision** | Build instead of buy: weighed against paid CRMs, then built on free plans (Supabase, Cloudflare, Resend), with pipeline stages and custom fields the team configures itself. |
| **My role** | Product owner and builder: requirements, data model, interface, deployment and the team's operating guide. |

## Features

- **Projects:** each product has its own leads, pipeline stages and custom fields.
- **Board and list:** drag leads between stages; search, filter, sort and export to CSV.
- **Lead timeline:** every change recorded with who and when; moving a lead to Lost requires a reason, and Revive brings it back.
- **Home:** your overdue and due-today follow-ups with one-tap rescheduling.
- **Daily digest:** an 08:00 email per person, with a retry at 08:10 for anyone the first run missed.
- **Dashboard:** leads and value per stage, open pipeline, won value and win rate.
- **Import:** CSV or Excel with column matching, local date and amount formats (`26/11/2026`, `Tk. 5,000`, `50,000/-`) and duplicate warnings.
- **Team admin:** roles (Admin, Member), per-project access, and access removal that takes effect on the next click.

## How it is built

```text
Browser ── Next.js 16 app (Cloudflare Workers, Singapore region)
              │  server-side reads and writes only
              ▼
          Supabase Postgres ── Row Level Security on every table
              │                 triggers write the lead timeline
              │                 pg_cron calls the digest at 08:00 / 08:10
              ▼
          Resend ── daily digest email
```

**Engineering decisions**
- **Rules live in the database.** Row Level Security on every table, plus database-enforced rules: Lost needs a reason, each project keeps a Won and a Lost stage, a lead's owner must have access to its project. An automated check runs about 45 security and rule cases against a real database (`npm run test:security`).
- **No secrets in the browser.** The build refuses to publish if a server secret ends up in the client bundle.
- **Digest that never double-sends.** A send is recorded only after it succeeds, so the 08:10 retry emails exactly the people the first run missed.
- **Fast on a free plan.** Hosting runs next to the database, link prefetching is off and the favicon is static, keeping each page within Cloudflare's free-tier limits as far as possible. Measured results are in the [acceptance report](docs/ACCEPTANCE.md).
- **"Today" in the team's time zone** (Asia/Dhaka), never the server's.

## Tech stack

Next.js 16 (App Router, TypeScript, Tailwind CSS 4), Supabase (Postgres, Auth, Row Level Security, pg_cron, Vault), Cloudflare Workers via OpenNext, Resend, dnd-kit, SheetJS.

## Run it locally

```bash
git clone https://github.com/rahibchy/lead-crm.git
cd lead-crm
npm install
cp .env.example .env.local      # then fill in your Supabase and Resend keys
npm run db:migrate              # create tables and security rules
npm run seed                    # optional: a demo project with 10 fictional leads
npm run dev                     # http://localhost:3000
```

Full setup (Supabase, Resend, Cloudflare, the daily email, team management, backups and free-plan limits) is in the [operations guide](docs/OPERATIONS.md).

## Project structure

```text
app/                 routes: home, board, leads, dashboard, settings, auth
components/          UI components
lib/                 data access, CSV/Excel import, email
supabase/migrations/ schema, security rules and triggers
scripts/             migrate, seed, security tests, Cloudflare build and deploy
docs/                operations guide, acceptance report, screenshots
```
