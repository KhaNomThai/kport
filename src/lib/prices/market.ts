import "server-only";
import { cacheLife } from "next/cache";
import { bangkokToday } from "@/lib/data/portfolio";
import type { Security } from "@/types/portfolio";
import * as finnhub from "./finnhub";
import { type SeriesKey, getTimeSeries } from "./twelvedata";

/**
 * Cached market data for search and the quote page. "use cache" keys each
 * result by its arguments and shares it across users, which keeps us inside
 * Finnhub's free ~60 calls/min. Errors (429 included) are never cached.
 */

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

export async function getQuote(symbol: string) {
  "use cache";
  // Free data is delayed anyway; 5 minutes keeps a busy dropdown cheap.
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  return finnhub.getQuote(symbol, apiKey());
}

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

/** Price history for the chart; null when no Twelve Data key is configured. */
export async function getPriceSeries(symbol: string, series: SeriesKey) {
  "use cache";
  // Intraday moves while the market is open; daily closes change once a day.
  cacheLife(
    series === "daily"
      ? { stale: 3600, revalidate: 6 * 3600, expire: 86400 }
      : { stale: 60, revalidate: series === "1D" ? 300 : 1800, expire: 86400 },
  );
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key) return null;
  return getTimeSeries(symbol, series, key);
}
