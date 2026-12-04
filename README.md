# BatteryLab — Solar Project Cost Management System

Internal web system for costing solar projects, applying profit margins, and routing
each project to the Finance Director for signed approval.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma · JWT sessions (httpOnly cookie).
All business logic is exposed as a JSON REST API under `/api`, so the planned mobile app can reuse it.

---

## Roles

| Role | Can do |
|---|---|
| **Electrical Engineer** | Self-register · create/edit projects (own only) · manage products & prices · cost calculator · send for approval · withdraw · view signed approved documents · approval history |
| **Finance Director** | Review approval requests · edit any part of the submitted cost sheet (separate working copy) · approve with drawn signature or decline with reason · history · **change own password only** (cannot create/delete accounts) |
| **Administrator** | Everything, plus user management, system settings and the audit log |

Initial accounts (created on first deploy only, never overwritten):

| Username | Password | Role |
|---|---|---|
| `admin` | `admin@6` | Administrator |
| `FinanceBL` | `FadminB34` | Finance Director |

> Change both passwords after the first sign-in (Account → Change password).

## How it works

1. **Products** — the price list (≈220 items imported from the office sheet). Add / edit / delete / restore,
   every change asks for confirmation and price changes require a reason. Full history per product
   and a global *Product history* page.
2. **Project** — customer & system details, products added from a searchable dropdown (code, name,
   brand, supplier, category), quantities, per-line VAT, bulk VAT on ticked items, additional charges
   (installation, transport, …), notes.
3. **Final cost calculator** — 20 / 25 / 30 % (configurable) or a custom margin.
   `Selling price = Total cost ÷ (1 − margin)` — identical to the office spreadsheet
   (930,000 @ 20 % → 1,162,500). Optional 18 % VAT on the final price. Payback estimate from kW × factor × rate.
4. **Send for approval** — the sheet is locked and the Finance Director is notified.
5. **Finance review** — edits happen on a *separate working copy*; the engineer's project is untouched and
   private finance notes are never visible to engineers. Approve (signature pad + name/title) or decline (reason required).
6. **Engineer receives** the decision: the signed approved document, or the decline reason to revise & resubmit.
7. **Reports** — printable A4 cost summary / quotation with logo, signature and APPROVED stamp (Print → Save as PDF).

8. **Material list & system lists** — add many products at once from a side panel, or from predefined
   lists (5 kW, 10 kW, or any list saved with *Save as list*).
9. **Supplier PDF import** — *Products → Import price list (PDF)* reads a digital price list in memory (never stored),
   matches lines to item codes, and updates prices only after you review and approve.
10. **Signatures** — engineers sign when sending for approval and the Finance Director signs when approving
    (draw, upload an image, or reuse the signature saved under *Account*). Both appear on the report.
11. **Reset system data** (admin, *System settings*) — removes all projects, approvals, notifications and the audit log
    before going live; user accounts are kept. Optionally restores the original product list.

Also included: light/dark theme, LKR ↔ USD switch (live rate with manual fallback — every amount in the
app and reports converts), notifications, account lockout after 5 failed sign-ins, audit log of all actions,
CSV exports, optimistic-concurrency protection against overwriting someone else's changes.

## Local development

Requirements: Node 20+, PostgreSQL 14+.

```bash
cp .env.example .env          # then fill DATABASE_URL, DIRECT_URL and AUTH_SECRET
npm install
npx prisma migrate deploy     # create tables
npm run db:seed               # accounts, settings, product catalogue
npm run dev                   # http://localhost:3000
```

Checks: `npm run typecheck` · `npm run lint` · `npm test` (calculation engine unit tests).

## Deploying to Vercel

1. **Create a database.** In Vercel → *Storage* → create a **Neon Postgres** database (or use any hosted Postgres).
2. **Import the GitHub repository** into Vercel (framework: Next.js — detected automatically).
3. **Environment variables** (Project → Settings → Environment Variables):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Pooled connection string (Neon: the `-pooler` URL, append `?sslmode=require`) |
   | `DIRECT_URL` | Direct (non-pooled) connection string — used for migrations |
   | `AUTH_SECRET` | A long random string: `openssl rand -base64 48` |

   With the Vercel/Neon integration you can set `DATABASE_URL` = `POSTGRES_PRISMA_URL` and
   `DIRECT_URL` = `POSTGRES_URL_NON_POOLING`.
4. **Deploy.** The `vercel-build` script runs automatically:
   `prisma generate → prisma migrate deploy → seed (idempotent) → next build`.
5. Sign in as `admin`, open **System settings** and fill in the company address, phone, email and VAT number
   (printed on every report), then change the default passwords.

Schema changes later: `npm run db:migrate -- --name <change>` locally, commit the new folder in
`prisma/migrations`, push — Vercel applies it on deploy.

## Project structure

```
prisma/                schema, migrations, seed + product catalogue
src/lib/calc.ts        calculation engine (shared by browser and server, unit-tested)
src/lib/server/        auth, db, projects, audit, settings, currency
src/app/api/           REST API (auth, products, projects, approvals, users, settings, …)
src/app/(app)/         signed-in pages
src/app/(auth)/        sign-in / register
src/components/        UI kit, cost sheet editor, report document, signature pad, …
src/middleware.ts      route protection by role
```

## App icon

The app icon (favicon, iPhone home-screen icon, web app manifest) lives in `src/app/icon.png`,
`src/app/apple-icon.png`, `src/app/favicon.ico` and `public/brand/icon-*.png`. The full-resolution
original, `public/brand/app-icon-master.png`, is the source for the future mobile app icons.

---

Designed & developed by **BatteryLab Digital** · Support: [batterylabdigital@gmail.com](mailto:batterylabdigital@gmail.com)
