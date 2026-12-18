# Changelog

All notable changes to KPort are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- **Account:** linking or changing an email asks for the current password, so someone with only a signed-in session can't attach their own email.

### Fixed

- **Quote page:** the "Your position" gain shows ฿, and on phones the table fits without sideways scrolling (shares and average cost show from tablet width up).

## [0.2.0] - 2026-12-18

Open sign-up, multiple portfolios, stock search, quote pages and price charts. The plan is in [docs/ROADMAP-v0.2.0.md](docs/ROADMAP-v0.2.0.md).

### Added

- **Sign-up:** anyone can create an account with a username and password at `/signup`; browsers can save and fill the password.
- **Multiple portfolios:** a `/portfolios` overview with per-portfolio cards and combined totals; create, rename and delete portfolios; a switcher in the header. Dashboard, transactions, import and export work per portfolio, and average cost and oversell checks are per portfolio. Old `/dashboard`, `/transactions` and `/import` URLs redirect to the overview.
- **Stock search and quote pages:** a search box in the header finds US stocks and ETFs with live price and change; `/quote/[symbol]` shows price, key stats, company info, last week's news and your position in each portfolio, with an "+ Add" link that opens a prefilled transaction form.
- **Price chart** on quote pages: 1D, 5D, 1M, 6M, YTD, 1Y and 5Y ranges with the change over the range (data from Twelve Data).
- **Transaction form** looks symbols up as you type and fills name, type, sector, exchange (and today's price for a trade dated today).
- **Account page:** `/account` shows the username and links (or changes) an email, which then also works for sign-in.

### Changed

- **Login** takes a username or a linked email plus a password.

### Removed

- Magic-link login.

### Fixed

- README screenshots now exist (`docs/screenshots/`).

## [0.1.0] - 2026-12-18

First MVP: it replaces the "Portfolio Tracker" Google Sheet, live at [kport.kulac.dev](https://kport.kulac.dev).

### Added

- **Calculation engine:** average-cost replay per symbol in USD and THB using the exchange rate on each trade date. It covers realized and unrealized gains, the split between stock-price gain and FX gain, today's move, weights, allocation by sector and asset type, and money invested per month. Built as pure functions with `decimal.js`, with hand-worked, property and golden tests.
- **Auth and data:** Supabase magic-link login, a session-refreshing proxy, and a Postgres schema with Row Level Security on every table plus an RLS isolation check script.
- **Transactions:** add, edit and delete with Zod validation shared by browser and server. Every change re-validates the whole ledger, so overselling is rejected.
- **Import:** CSV import from the Google Sheet "Transactions" and "Tickers" tabs or a KPort export, with a preview. Content-hash duplicate detection makes re-imports idempotent, and a batch is rolled back if it would break the ledger.
- **Prices:** Finnhub quotes and Frankfurter USD/THB fetched server-side only, a 15-minute shared cache, an "Update prices" button, per-symbol manual price overrides, and a daily Vercel Cron refresh after the US close.
- **Dashboard:** market value hero, KPI cards, allocation strip, "Where the gain comes from", allocation by sector and asset type, best and worst performers, biggest moves today, a sortable holdings table with totals, a money-invested-per-month chart and an empty state.
- **Export:** Excel workbook (Summary, Holdings, Transactions), UTF-8 CSV with BOM for transactions and holdings, and a JSON backup that `/import` can restore.
- **Deploy:** Vercel with a custom domain, security headers (frame blocking, CSP base directives, HSTS, nosniff, referrer and permissions policies) and a public `/api/health` route.
- **Tooling:** GitHub Actions CI (lint, type-check, tests, build), ESLint, Prettier and Vitest.

### Fixed

- Same-day trades replay BUYs before SELLs, so a buy and a sell on one day no longer report a false oversell.

[Unreleased]: https://github.com/KhaNomThai/kport/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/KhaNomThai/kport/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/KhaNomThai/kport/releases/tag/v0.1.0
