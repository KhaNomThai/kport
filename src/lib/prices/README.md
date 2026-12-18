# prices

Market data, **server-side only** (API keys never reach the browser):

- `finnhub.ts` — latest quote + previous close per symbol
- `fx.ts` — USD→THB rate from the Frankfurter API
- cache logic so we don't hit rate limits; manual price override as fallback

Added in Step 8.
