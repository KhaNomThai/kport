import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isFresh, staleSymbols } from "./cache";
import { RateLimitError, getQuote } from "./finnhub";
import { getUsdThb } from "./fx";

export interface RefreshResult {
  updated: string[];
  /** Cached quote still younger than 15 minutes: no API call made. */
  cached: string[];
  failed: { symbol: string; error: string }[];
  fx: "cached" | "updated" | "failed";
}

// Sequential calls with a gap: well under Finnhub's free 60 calls/min for a
// typical portfolio, and a 429 stops the run instead of hammering the API.
const GAP_MS = 250;
const MAX_PER_RUN = 50;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Refreshes stale quotes for `symbols` and the USD/THB rate in the shared cache. */
export async function refreshPrices(symbols: string[]): Promise<RefreshResult> {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) throw new Error("Missing FINNHUB_API_KEY (see .env.example)");
  const db = createAdminClient();
  const now = Date.now();

  const { data: cachedRows, error } = await db
    .from("quotes")
    .select("symbol, fetched_at")
    .in("symbol", symbols);
  if (error) throw new Error(error.message);
  const stale = staleSymbols(symbols, cachedRows, now);
  const result: RefreshResult = {
    updated: [],
    cached: [...new Set(symbols)].filter((s) => !stale.includes(s)),
    failed: [],
    fx: "cached",
  };

  for (const [i, symbol] of stale.slice(0, MAX_PER_RUN).entries()) {
    if (i > 0) await sleep(GAP_MS);
    try {
      const q = await getQuote(symbol, apiKey);
      const { error: e } = await db.from("quotes").upsert({
        symbol,
        price: q.price,
        prev_close: q.prevClose,
        fetched_at: new Date().toISOString(),
      });
      if (e) throw new Error(e.message);
      result.updated.push(symbol);
    } catch (e) {
      result.failed.push({ symbol, error: message(e) });
      if (e instanceof RateLimitError) break;
    }
  }

  const { data: fxRow } = await db
    .from("fx_rates")
    .select("fetched_at")
    .eq("pair", "USDTHB")
    .maybeSingle();
  if (!isFresh(fxRow?.fetched_at, now)) {
    try {
      const rate = await getUsdThb();
      const { error: e } = await db
        .from("fx_rates")
        .upsert({ pair: "USDTHB", rate, fetched_at: new Date().toISOString() });
      if (e) throw new Error(e.message);
      result.fx = "updated";
    } catch (e) {
      result.fx = "failed";
      result.failed.push({ symbol: "USD/THB", error: message(e) });
    }
  }
  return result;
}
