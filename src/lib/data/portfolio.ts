import {
  computeHoldings,
  computePositions,
  computeSummary,
  monthlyInvested,
} from "@/lib/calc";
import { resolveQuotes } from "@/lib/prices/resolve";
import type { createClient } from "@/lib/supabase/server";
import { getUsdThbRate, listManualPrices, listQuotes } from "./prices";
import { listSecurities, listTransactions } from "./transactions";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Today's date in Thailand as "YYYY-MM-DD" (the user's day, not UTC's). */
export const bangkokToday = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

/**
 * Everything the dashboard and the exports show, computed once from the ledger.
 * null when the user has no transactions yet.
 */
export async function loadPortfolio(db: Db) {
  const [ledger, securities, manual, fx] = await Promise.all([
    listTransactions(db),
    listSecurities(db),
    listManualPrices(db),
    getUsdThbRate(db),
  ]);
  const newest = ledger[0];
  if (!newest) return null;

  const { positions } = computePositions(ledger);
  const symbols = positions.filter((p) => p.shares > 0).map((p) => p.symbol);
  const market = await listQuotes(db, symbols);
  const { quotes, source } = resolveQuotes(symbols, manual, market);
  // No cached FX yet: the newest trade's rate is the best estimate we have.
  const fxNow = fx?.rate ?? newest.usdThb;
  const holdings = computeHoldings(positions, quotes, securities, fxNow);

  return {
    ledger,
    securities,
    manual,
    fx,
    market,
    source,
    fxNow,
    holdings,
    summary: computeSummary(holdings, positions, fxNow),
    monthly: monthlyInvested(ledger, bangkokToday().slice(0, 7)),
  };
}
