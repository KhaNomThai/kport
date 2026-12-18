# calc

Calculation engine: average-cost holdings, realized/unrealized P&L in USD and THB, price-vs-FX gain split, monthly invested amounts.

**Pure functions only** — no I/O, no fetch, no database. Input is a list of transactions (+ current prices/FX), output is plain data. Uses `decimal.js` for all money and share maths; rounding happens only in the UI. Fully covered by Vitest golden tests (Step 4).
