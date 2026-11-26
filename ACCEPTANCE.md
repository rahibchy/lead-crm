# Trellis: acceptance results

Live site: https://your-app.your-subdomain.workers.dev (Cloudflare Workers **Free**, running in Singapore next to the Supabase database).
Tested on 26 Nov 2026 on the live site, except where noted. Owner checks are marked "confirmed by owner".

## Open item

| Item | Status |
|---|---|
| First unattended 08:00 Dhaka digest (27 Nov) | **Waiting for owner to confirm.** It's scheduled at 02:00 UTC with a retry at 02:10 UTC; the scheduler runs on UTC. |

## Cloudflare free-plan CPU limit (10 ms per request)

| | Result |
|---|---|
| Requests measured during live testing | about 212 |
| Over 10 ms of CPU | about 206 (typical page: 25–120 ms) |
| **Refused with Error 1102** | **2**: the 200-lead list page and its tab-icon request, in the same second, during a deliberately fast burst (9 heavy page loads in 30 seconds). A reload worked straight away. |
| Fixes made after measuring | link pre-loading off (one board view was causing ~470 requests); tab icon served as a static file; 08:10 retry for the daily email |

What to do if Error 1102 becomes regular: see README → "If you see Error 1102" (upgrade to Workers Paid, $5/month, no code changes).

## Acceptance tests

| # | Test | Result | Evidence |
|---|---|---|---|
| 1 | Add a teammate; they see the CRM. Remove them; next login refused | Pass | Added on the live Team page with a generated password (the owner chose admin-set passwords over invite emails). Logged in as them through Supabase and sent a live request with their session: they saw only their project, and the live site served them the CRM. After **Remove access**, their next login was refused ("User is banned"). |
| 2 | Projects A and B; switching shows only that project's leads | Pass | Board showed 3 leads in one project and 200 in the other, with no mixing. Switching took 0.7 s and 1 request. |
| 3 | Rename, reorder, add and delete a stage; board updates | Pass | Board showed "Demo call" (renamed), Negotiation moved first, the new "Proposal sent", and Outreach deleted with its lead moved first. |
| 4 | Drag Demo → Negotiation, reload; phone stage picker | Pass | The desktop drag (Demo call → Proposal sent) moved on screen in 14 ms. At phone width the picker moved a lead Demo → Negotiation. Both stayed after reload. |
| 5 | Industry dropdown shows on every lead and can be filtered | Pass | Added through Settings. Present on all 3 leads. Filtering Industry = Fintech showed 1 of 3. |
| 6 | Move and note; timeline shows both with name and time | Pass | "rahib moved it from Negotiation to Proposal sent" and "rahib added a note", each with Dhaka time. |
| 7 | Lost without reason blocked; with reason saved; Revive logged | Pass | Without a reason the button is disabled, and the database also refuses it (automated security test). With "No budget" the lead was saved as Lost. Revive returned it to "Demo call", logged, and it stayed after reload. |
| 8 | Follow-up today appears in Today/Overdue; digest includes it | Pass | Shown under Today on Home. **Send digest now** sent "6 follow-ups", matching Home. Confirmed by owner: the email lists "Accept Outreach Co". |
| 9 | Import a 20-row spreadsheet; export opens in Excel | Pass | Live: a 20-row CSV import created 20 leads. "Tk." amounts, day-first dates and +880 / 017… phones were stored correctly. The .xlsx import was tested on the local copy and created 20 leads; it's the same in-browser import code. Confirmed by owner: an exported CSV opens in Excel with correct columns, dates and phone numbers. |
| 10 | Dashboard counts and totals match the list view | Pass | All 5 stages matched in count and total value. Win rate 3 ÷ (3 + 3) = 50%. |
| 11 | At phone width: open lead, change stage, add note in under 30 s | Pass | 18.9 s, including test-tool overhead. |

## 200-lead check (about two years of volume)

| Page | Result | CPU per load | Server time |
|---|---|---|---|
| Board (200 cards) | 3 of 3 loaded | 116–121 ms | 0.18–0.29 s |
| List (200 rows) | 4 loaded, **1 refused (Error 1102)** | 100–123 ms (one at 449 ms) | 0.18–0.98 s |
| Dashboard | 3 of 3 loaded | 24–33 ms | 0.07–0.15 s |
| Export CSV | 200 rows + header | runs in the browser (no server CPU) | — |

## Other checks

- **Security:** 45 automated checks against the live database pass. Logged-out visitors and removed people see nothing, members see only their projects, and no table or function is open to logged-out visitors.
- **Address:** Supabase Site URL, Redirect URLs and the Vault digest address all point at https://your-app.your-subdomain.workers.dev, checked directly in Supabase. The old b2b-crm address is deleted.
- **Email:** confirmed by owner that the clean test digest in the new design looks good.
- **Secrets:** each build is scanned and blocked if any secret value is in the uploaded bundle.

## Not done (by decision)

- Dark mode (a nice-to-have, skipped for now).
