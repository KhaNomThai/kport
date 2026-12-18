# KPort — personal US stock/ETF portfolio tracker

## What this is
KPort is my personal portfolio tracker web app, like Google Finance portfolios but built around a transaction ledger, viewed in Thai baht (THB), with Excel/CSV export. It replaces my Google Sheet "Portfolio Tracker". Owner: Kulachart (kulac.dev). It will be deployed at https://kport.kulac.dev and used as a portfolio project for job applications, so code quality and README matter.
A detailed Thai overview (usage, architecture, data model, stack, ops, known limits) is in docs/OVERVIEW.md — read it when a task needs more context.

## How to work with me (IMPORTANT)
- I am a Computer Engineering student learning full-stack. Explain what you do and WHY, in Thai, keeping technical terms, library names and jargon in English.
- Write clean, well-commented code. Comment the reasoning behind non-obvious logic, not the obvious.
- Work only on the step I give you. When the step is done: run lint, type-check and tests, summarise what changed, list files touched, explain key concepts briefly, and STOP. Do not start the next step.
- Before installing a package that is not in the stack below, ask me first and say why.
- Before any git push, creating repos, or touching anything outside this folder, ask me first.
- Never commit secrets. All keys live in .env.local (gitignored); keep .env.example updated with empty placeholders.
- Use a feature branch per step (e.g. feat/step-04-calc-engine) and Conventional Commits (feat:, fix:, test:, chore:, docs:, refactor:). Commit in small logical pieces.
- Code, migrations and config go through a PR (CI + Vercel preview must pass before merge, because main deploys straight to production). Docs-only changes (docs/, README, CHANGELOG, CLAUDE.md) may be committed and pushed straight to main.
- If something in my instructions is wrong or there is a clearly better approach, tell me before doing it.

## Tech stack
- Next.js (latest stable, App Router, src/ dir) + TypeScript (strict)
- Tailwind CSS
- Supabase: Postgres + Auth + Row Level Security, via @supabase/ssr; schema managed by Supabase CLI migrations in supabase/migrations
- shadcn/ui components (optional, built on Radix UI) + lucide-react icons
- Zod for validation, Server Actions for mutations
- PapaParse for CSV import
- Vitest for tests
- Recharts for charts
- SheetJS (xlsx) for export
- decimal.js for money/share maths in the calc engine
- Prices: Finnhub quote API (server-side only). Price history chart: Twelve Data time_series (server-side only). FX USD→THB: Frankfurter API. Manual price override as fallback.
- Deploy: Vercel

## Folder structure
src/app/            routes: (auth)/login, dashboard, transactions, import, api/
src/components/     UI components
src/lib/calc/       calculation engine — PURE functions, no I/O, fully tested
src/lib/supabase/   server + browser clients
src/lib/prices/     finnhub.ts, fx.ts, cache logic
src/lib/export/     xlsx / csv / json
src/types/          shared types
supabase/migrations/
tests/fixtures/     golden data from my Google Sheet

## Domain rules (the source of truth)
- Transactions are the single source of truth. Holdings and summaries are ALWAYS computed from transactions, never stored.
- Each transaction stores: date, type (BUY | SELL), symbol, quantity (fractional, up to 7+ decimals), price_usd per share, fee_usd (default 0), usd_thb rate ON THAT TRADE DATE.
- Cost method: AVERAGE COST, processed per symbol in date order:
  - BUY:  shares += q; costUSD += q*p + fee; costTHB += (q*p + fee) * fx_trade
  - SELL: f = q / shares; removedUSD = costUSD*f; removedTHB = costTHB*f
          realizedUSD += (q*p − fee) − removedUSD
          realizedTHB += (q*p − fee) * fx_trade − removedTHB
          shares −= q; costUSD −= removedUSD; costTHB −= removedTHB
  - Selling more than currently held is a validation error.
- Portfolio maths (fxNow = current USD/THB):
  - valueUSD = shares * priceNow; valueTHB = valueUSD * fxNow
  - unrealizedTHB = valueTHB − costTHB
    - gain from stock prices = (valueUSD − costUSD) * fxNow
    - gain from exchange rate = costUSD * fxNow − costTHB
    (these two add up exactly to unrealizedTHB)
  - today THB = shares * (priceNow − prevClose) * fxNow
  - return THB % = unrealizedTHB / costTHB; return USD % = (valueUSD − costUSD) / costUSD
  - weight = valueTHB / total valueTHB
  - avg buy FX = total costTHB / total costUSD
  - money invested per month = sum of BUY amounts in THB grouped by YYYY-MM
- Use decimal.js inside the engine; round only when displaying (THB 0 dp in cards, 2 dp in tables; USD 2 dp; shares 4 dp in holdings, 7 dp in transactions).
- Dates are plain YYYY-MM-DD strings (trade date as recorded). Never convert them through UTC.

## UI language
All UI text in English (Market value, Cost basis, Unrealized gain, Holdings, BUY/SELL). Gains green, losses red. Mobile-friendly, dark mode supported.
