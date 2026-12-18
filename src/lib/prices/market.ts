import "server-only";
import { cacheLife } from "next/cache";
import { bangkokToday } from "@/lib/data/portfolio";
import type { Security } from "@/types/portfolio";
import * as finnhub from "./finnhub";
import { type SeriesKey, getTimeSeries } from "./twelvedata";

/**
 * Cached market data for search and the quote page. "use cache" keys each
 * result by its arguments and shares it across users, which keeps us inside
 * Finnhub's free ~60 calls/min. Errors are never cached.
 */

/** A 429, carried out of the cache as a value (see `limited`). */
type Limited<T> = T | { rateLimited: true };
type Life = { stale: number; revalidate: number; expire: number };

/**
 * Production builds replace the message of any error thrown out of a
 * "use cache" function, so callers could no longer tell a 429 from a bad
 * symbol. A 429 therefore leaves the cache as a value, kept for under a
 * minute, and `unlimited` re-throws it outside the cache.
 */
async function limited<T>(
  load: () => Promise<T>,
  life: Life,
): Promise<Limited<T>> {
  try {
    const value = await load();
    cacheLife(life);
    return value;
  } catch (e) {
    if (!(e instanceof Error && /rate limit/i.test(e.message))) throw e;
    cacheLife("seconds");
    return { rateLimited: true };
  }
}

function unlimited<T>(value: Limited<T>): T {
  if (value && typeof value === "object" && "rateLimited" in value)
    throw new Error("Rate limit reached; try again in a minute.");
  return value as T;
}

function apiKey(): string {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new Error("Missing FINNHUB_API_KEY (see .env.example)");
  return key;
}

export async function searchSymbols(query: string) {
  "use cache";
  cacheLife("days");
  return finnhub.searchSymbols(query, apiKey());
}

async function cachedQuote(symbol: string) {
  "use cache";
  // Free data is delayed anyway; 5 minutes keeps a busy dropdown cheap.
  return limited(() => finnhub.getQuote(symbol, apiKey()), {
    stale: 60,
    revalidate: 300,
    expire: 3600,
  });
}

export const getQuote = async (symbol: string) =>
  unlimited(await cachedQuote(symbol));

export async function getProfile(symbol: string) {
  "use cache";
  cacheLife("days");
  return finnhub.getProfile(symbol, apiKey());
}

export async function getMetrics(symbol: string) {
  "use cache";
  cacheLife("days");
  return finnhub.getMetrics(symbol, apiKey());
}

export async function getNews(symbol: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 1800, expire: 86400 });
  return finnhub.getNews(symbol, bangkokToday(), apiKey());
}

/**
 * What the ledger stores about a symbol. ETFs have no profile, so the name
 * and asset type come from search (an exact symbol match).
 */
export async function securityInfo(symbol: string): Promise<Security> {
  const [profile, hits] = await Promise.all([
    getProfile(symbol),
    searchSymbols(symbol),
  ]);
  const hit = hits.find((h) => h.symbol === symbol);
  return {
    symbol,
    name: profile?.name || hit?.name || "",
    assetType: hit?.assetType ?? "Stock",
    sector: profile?.industry || (hit?.assetType === "ETF" ? "ETF" : ""),
    exchange: profile?.exchange ?? "",
  };
}

async function cachedSeries(symbol: string, series: SeriesKey) {
  "use cache";
  // Intraday moves while the market is open; daily closes change once a day.
  const life =
    series === "daily"
      ? { stale: 3600, revalidate: 6 * 3600, expire: 86400 }
      : { stale: 60, revalidate: series === "1D" ? 300 : 1800, expire: 86400 };
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key) {
    cacheLife(life);
    return null;
  }
  return limited(() => getTimeSeries(symbol, series, key), life);
}

/** Price history for the chart; null when no Twelve Data key is configured. */
export const getPriceSeries = async (symbol: string, series: SeriesKey) =>
  unlimited(await cachedSeries(symbol, series));
