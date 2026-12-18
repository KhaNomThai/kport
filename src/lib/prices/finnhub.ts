/**
 * Finnhub quote client. The API key is passed in by server code (refresh.ts),
 * never read from a NEXT_PUBLIC_ variable, so it can't end up in the browser.
 * GET /api/v1/quote?symbol=X → { c: current, pc: previous close, t: unix time, ... }
 */

export interface MarketQuote {
  price: number;
  prevClose: number;
}

/** Free tier allows ~60 calls/min; a 429 means stop this run and try later. */
export class RateLimitError extends Error {
  constructor() {
    super("Finnhub rate limit reached; try again in a minute.");
  }
}

const TIMEOUT_MS = 8_000;

export async function getQuote(
  symbol: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<MarketQuote> {
  const res = await fetchFn(
    `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}`,
    {
      // Header rather than ?token= so the key stays out of URLs and logs.
      headers: { "X-Finnhub-Token": apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    },
  );
  if (res.status === 429) throw new RateLimitError();
  if (!res.ok) throw new Error(`Finnhub HTTP ${res.status} for ${symbol}`);

  const body = (await res.json()) as { c?: unknown; pc?: unknown };
  const c = Number(body.c);
  const pc = Number(body.pc);
  // Unknown symbols come back as HTTP 200 with zeros, not an error.
  if (!(c > 0)) throw new Error(`No quote for ${symbol}`);
  return { price: c, prevClose: pc > 0 ? pc : c };
}
