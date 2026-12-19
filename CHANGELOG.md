# Changelog

All notable changes to KPort are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- **Saving from two tabs at once** can no longer oversell: saves, deletes and imports go through one database function that writes only if the ledger hasn't changed since it was checked (`portfolios.ledger_version`), and otherwise checks again on the new ledger. An import goes in whole or not at all.
- **Total gain %** on the dashboard is over all money invested (every BUY in THB), so it no longer shoots up after selling most of a position.
- **"Last updated"** on the dashboard shows Bangkok time; on page load it showed UTC.
- **1D chart** on the quote page measures from the previous close, so its change and % match the header.

### Added

- CI applies every migration to a Supabase Postgres and runs the SQL checks (`rls_check.sql`, new `ledger_check.sql`) on every PR.

## [0.3.0] - 2026-12-19

Fixes from a full code review: correct numbers for long ledgers and same-day trades, rate-limited sign-in, safer CSV and clearer errors.

### Added

- **Rate limits:** at most 5 sign-ups an hour and 10 password checks (sign-in, email linking) per 5 minutes from one IP.
- **Error page** with "Try again" for anything unexpected, instead of the bare default page.

### Changed

- **Account:** linking or changing an email asks for the current password, so someone with only a signed-in session can't attach their own email.
- **Same-day trades** replay in the order they were entered (new `seq` column), not BUYs first: selling and buying back on one day now gives the right realized gain and average cost. Existing ledgers keep their numbers.
- **Amounts** are rounded to the decimals the database stores (price 6, quantity 10) before they are checked, and absurdly large ones are refused with a clear message.
- **Light-mode gain/loss colours** are darker so they meet WCAG AA contrast; the BUY/SELL toggle shows keyboard focus.

### Fixed

- **Long ledgers:** portfolios with more than 1,000 transactions lost their oldest trades (PostgREST's row cap), and the daily price refresh failed once all users' trades passed 1,000 rows.
- **A broken ledger** (e.g. from saving in two tabs at once) no longer takes every page down: the dashboard and Transactions page say which row to fix, the fix is allowed, and backups still export.
- **Daily price refresh** no longer redoes the same 50 symbols every day; it refreshes the oldest quotes first.
- **CSV export** guards cells starting with `= + - @` so Excel shows them as text instead of running a formula; imported Tickers and backups are validated like the form.
- **Quote page** no longer crashes on a malformed company website from Finnhub.
- Database error details are no longer shown in the browser.
- The overview loads all portfolios with one query per table, and the quote page reads only that symbol's trades.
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

[Unreleased]: https://github.com/KhaNomThai/kport/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/KhaNomThai/kport/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/KhaNomThai/kport/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/KhaNomThai/kport/releases/tag/v0.1.0
