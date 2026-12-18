# KPort

[![CI](https://github.com/KhaNomThai/kport/actions/workflows/ci.yml/badge.svg)](https://github.com/KhaNomThai/kport/actions/workflows/ci.yml)

**A personal US stock & ETF portfolio tracker for a Thai investor: every number in baht, built on a transaction ledger.**

Brokers and Google Finance show a US portfolio in dollars. When you invest from Thailand, the number that matters is how many **baht** you put in and how many baht it is worth now, and part of that gain or loss comes from the USD/THB exchange rate rather than the stocks. KPort records each trade together with the exchange rate on that day. It rebuilds every holding from that ledger with average-cost accounting and splits each gain into **"from stock prices"** and **"from the exchange rate"**. It replaces my Google Sheet and exports straight back to Excel.

**Live:** [kport.kulac.dev](https://kport.kulac.dev) (open sign-up with username + password)

![Dashboard](docs/screenshots/dashboard.png)

## Features

- **Transaction ledger as the single source of truth.** Holdings, cost basis and P&L are always computed, never stored. Fractional shares up to 7 decimals.
- **Average-cost engine in USD and THB** with `decimal.js`. Realized and unrealized gains, a price vs FX gain split, today's move, weights and money invested per month.
- **Dashboard:** market value hero, KPI cards, allocation strip, allocation by sector and asset type, best and worst performers, biggest moves today, a sortable holdings table and a monthly-invested chart.
- **Multiple portfolios** with an overview of combined totals. Average cost and oversell checks run per portfolio.
- **Stock search and quote pages:** a header search box for US stocks and ETFs, and `/quote/[symbol]` with price, key stats, company info, recent news, your position in each portfolio and a **price chart** (1D to 5Y).
- **Live prices:** Finnhub quotes and Frankfurter USD/THB, called server-side only. They are cached for 15 minutes, refreshed by a daily cron, and can be overridden manually per symbol.
- **Import** from the Google Sheet CSV (or a KPort export) with a preview. Duplicate detection by content hash makes re-imports idempotent.
- **Export** to Excel (Summary / Holdings / Transactions), UTF-8 CSV that opens correctly in Excel, and a JSON backup that can be imported back.
- **Secure by default:** Supabase Auth (username + password, optional linked email, rate-limited per IP) and Postgres Row Level Security on every table. Secrets stay on the server, and every response carries security headers.
- Responsive down to 360 px, dark mode, keyboard accessible.

<!-- Screenshots live in docs/screenshots/ (PNG, light mode, 1280 px wide; mobile at 390 px). -->

| Quote page and price chart             | Holdings                                   |
| -------------------------------------- | ------------------------------------------ |
| ![Quote](docs/screenshots/quote.png)   | ![Holdings](docs/screenshots/holdings.png) |
| **Import preview**                     | **Mobile**                                 |
| ![Import](docs/screenshots/import.png) | ![Mobile](docs/screenshots/mobile.png)     |

Screenshots show a made-up demo portfolio.

## Architecture

```mermaid
flowchart LR
    U[Browser] -->|pages, Server Actions| N[Next.js on Vercel]
    C["Vercel Cron<br/>22:00 UTC Mon-Fri"] -->|"GET + CRON_SECRET"| R["/api/prices/refresh"]
    N --- R
    N -->|user session, RLS| DB[(Supabase Postgres)]
    N -->|username + password| A[Supabase Auth]
    R -->|"secret key: price cache"| DB
    R -->|quotes| F[Finnhub]
    R -->|"USD/THB"| X[Frankfurter]
    N -->|"search, quote page (use cache)"| F
    N -->|"price history (use cache)"| T[Twelve Data]
```

- **Server Components** read the ledger with the user's session, so Row Level Security scopes every query to that user. The pure calc engine turns it into holdings.
- **Mutations** (add, edit, delete, import, manual price) are **Server Actions** that re-validate input with Zod and re-check the whole ledger. For example, you cannot sell more shares than you held on that date.
- **Prices** are a shared cache (`quotes`, `fx_rates`) that only the server writes, using the Supabase secret key. API keys never reach the browser.
- **Market data for search and quote pages** (search results, profiles, news, price history) is not user data, so it is cached with Next.js `"use cache"` and shared by all users instead of stored in tables. That keeps usage within the free API quotas (Finnhub ~60 calls/min, Twelve Data 8/min).
- **Exports** are built in a Route Handler (`/api/export`), so the SheetJS library is never shipped to the client.

## How the numbers work

Each symbol's transactions are replayed in date order using **average cost**. Each BUY adds its cost in USD and also in THB, using the exchange rate **on the trade date**. Each SELL removes the same fraction of both cost buckets.

```
BUY  q @ p, fee, fx:   shares += q;  costUSD += q·p + fee;  costTHB += (q·p + fee)·fx
SELL q @ p, fee, fx:   f = q / shares
                       realizedTHB += (q·p − fee)·fx − costTHB·f
                       shares −= q;  costUSD −= costUSD·f;  costTHB −= costTHB·f
```

The unrealized gain in baht splits **exactly** into two parts:

```
unrealizedTHB = valueUSD·fxNow − costTHB
              = (valueUSD − costUSD)·fxNow     ← from stock prices
              + (costUSD·fxNow − costTHB)      ← from the exchange rate
```

**Worked example.** You buy 10 shares at $100 when USD/THB is 33, so the cost is $1,000 or ฿33,000. Later the price is $110 and USD/THB is 35:

|                        |                                      |
| ---------------------- | ------------------------------------ |
| Market value           | 10 × $110 = $1,100 → **฿38,500**     |
| Unrealized gain        | 38,500 − 33,000 = **+฿5,500**        |
| from stock prices      | ($1,100 − $1,000) × 35 = **+฿3,500** |
| from the exchange rate | $1,000 × 35 − ฿33,000 = **+฿2,000**  |

Next you sell 4 shares at $120 with a $1 fee and USD/THB at 34. That is f = 0.4, so ฿13,200 of cost leaves the position. Realized gain = (4 × 120 − 1) × 34 − 13,200 = **+฿3,086**. The remaining 6 shares keep a cost of $600 / ฿19,800, so the average cost does not change when you sell.

Money and share maths uses `decimal.js` throughout. Numbers are rounded only for display.

## Tech stack

|         |                                                                                                             |
| ------- | ----------------------------------------------------------------------------------------------------------- |
| App     | Next.js 16 (App Router, Server Components, Server Actions, Cache Components), React 19, TypeScript (strict) |
| UI      | Tailwind CSS 4, Recharts, IBM Plex Sans                                                                     |
| Data    | Supabase (Postgres, Auth, RLS), schema managed with Supabase CLI migrations                                 |
| Logic   | `decimal.js`, Zod, PapaParse, SheetJS                                                                       |
| Prices  | Finnhub (quotes, search, profiles, news), Twelve Data (price history), Frankfurter (FX)                     |
| Quality | Vitest, ESLint, Prettier, GitHub Actions CI                                                                 |
| Hosting | Vercel (with Cron), Cloudflare DNS                                                                          |

```
src/
  app/            routes: login, signup, account, portfolios/[id]/{transactions,import}, quote/[symbol], api/{prices,export,chart,search,security,health}
  components/     shared UI (symbol search, export menu, sign-out)
  lib/calc/       calculation engine: pure functions, no I/O, fully tested
  lib/data/       Supabase queries (the only place that talks to the DB)
  lib/prices/     Finnhub, Twelve Data, Frankfurter, caches and refresh job
  lib/import/     CSV parsing and duplicate detection
  lib/export/     xlsx / csv / json builders
supabase/
  migrations/     schema + RLS policies
  tests/          RLS isolation check
```

## Local setup

Requirements: Node.js LTS, and either a Supabase project or Docker (for a local Supabase).

```bash
git clone https://github.com/KhaNomThai/kport.git && cd kport
npm ci
cp .env.example .env.local      # then fill it in, see below
```

**Database.** Choose one:

```bash
# A) Local Supabase (Docker)
npx supabase start               # prints the API URL, publishable and secret keys
npx supabase migration up        # applies supabase/migrations

# B) Hosted Supabase project
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote     # CLI 3.x targets the local stack unless --remote is given
# IPv4-only network? pass the Session pooler URL instead: --remote="postgresql://postgres.<ref>:<password>@<pooler-host>:5432/postgres"
```

**Environment variables** (`.env.local`; see `.env.example` for notes):

| Variable                               | Where            | Purpose                                                          |
| -------------------------------------- | ---------------- | ---------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | browser + server | Supabase API URL                                                 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Public key (RLS protects the data)                               |
| `SUPABASE_SECRET_KEY`                  | **server only**  | Price cache, sign-up, username lookup, rate limits; bypasses RLS |
| `FINNHUB_API_KEY`                      | **server only**  | Stock quotes ([free key](https://finnhub.io))                    |
| `TWELVE_DATA_API_KEY`                  | **server only**  | Price chart history ([free key](https://twelvedata.com))         |
| `CRON_SECRET`                          | **server only**  | Lets the cron call the refresh route (`openssl rand -hex 32`)    |

Then run `npm run dev` and open http://localhost:3000. Create an account at `/signup`. Emails (only sent when you link an address in Account) land in the local mail viewer at http://localhost:54324.

| Script                               |                                                    |
| ------------------------------------ | -------------------------------------------------- |
| `npm run dev`                        | Dev server                                         |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit`                            |
| `npm test` / `npm run coverage`      | Vitest / with coverage                             |
| `npm run build`                      | Production build                                   |
| `npm run db:types`                   | Regenerate `src/types/database.ts` from the schema |

## Testing

- **Unit tests (Vitest):** the calc engine (average cost, sells, fees, validation, the price/FX split always summing to the unrealized total), CSV import and duplicate detection, price providers with mocked `fetch`, cache ageing, and the export builders. This includes **round-trip tests**: export → import returns the same transactions.
- **Golden test** (`tests/golden.test.ts`): replays my real 33-trade ledger and checks it against the Google Sheet it replaces (cost ฿59,006.16, value ฿64,437.32, gain +฿5,431.16 at fixed prices). The fixture holds real trades, so it is gitignored and the suite **skips in CI**.
- **SQL checks** (`supabase/tests/`): `rls_check.sql` creates two users and proves neither can read or write the other's rows; `ledger_check.sql` proves ledger writes are atomic and refuse a stale version. Both run in a transaction that rolls back.
- **CI** runs lint, type-check, tests and a build (with empty env vars) on every push and PR, and applies every migration to a Supabase Postgres in Docker to run the SQL checks.

## Deployment

On Vercel with the environment variables above (Production + Preview), `vercel.json` schedules `GET /api/prices/refresh` at **22:00 UTC Mon–Fri**. That is after the US close in both EST and EDT, and 05:00 in Bangkok. Supabase Auth needs the site URL and `/auth/callback` redirect URLs for production, previews and localhost (used by the link-email confirmation), and **Secure email change** turned off, because username-only accounts sit on a placeholder email that can't receive the old-address confirmation. `GET /api/health` is a public liveness check.

## Roadmap

- Dividends, with the 15% US withholding tax
- Stock splits
- Historical portfolio value chart
- Money-weighted (XIRR) and time-weighted (TWR) returns
- Benchmark against the S&P 500

## License

[MIT](LICENSE) © 2026 Kulachart Parnduangkeaw
