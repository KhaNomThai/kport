# prices

Market data, **server-side only** (API keys never reach the browser):

- `finnhub.ts` — quote, symbol search, company profile, key metrics, news (pure parsers + thin fetchers)
- `market.ts` — the same calls behind Next.js `"use cache"`, shared by all users (search/quote page)
- `fx.ts` — USD→THB rate from the Frankfurter API
- cache logic so we don't hit rate limits; manual price override as fallback

Added in Step 8.
