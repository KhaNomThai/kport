import {
  computeHoldings,
  computePositions,
  computeSummary,
  monthlyInvested,
  validateTransactions,
} from "@/lib/calc";
import { resolveQuotes } from "@/lib/prices/resolve";
import type { createClient } from "@/lib/supabase/server";
import type { Position, Transaction } from "@/types/portfolio";
import { getUsdThbRate, listManualPrices, listQuotes } from "./prices";
import { listLedgers, listSecurities } from "./transactions";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Today's date in Thailand as "YYYY-MM-DD" (the user's day, not UTC's). */
export const bangkokToday = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

export interface PortfolioRef {
  id: string;
  name: string;
}

/** The user's portfolios, oldest first (RLS scopes the query). */
export async function listPortfolios(db: Db): Promise<PortfolioRef[]> {
  const { data, error } = await db
    .from("portfolios")
    .select("id, name")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Everything the dashboards and exports show, for one portfolio or all of
 * them, with one query per table however many portfolios there are.
 * Portfolios without transactions are left out of the map. A ledger that
 * fails validation (e.g. two tabs saved at once) comes back as "invalid"
 * with its errors instead of throwing, so the pages can still show it.
 */
export async function loadPortfolios(db: Db, portfolioId?: string) {
  const [ledgers, securities, manual, fx] = await Promise.all([
    listLedgers(db, { portfolioId }),
    listSecurities(db),
    listManualPrices(db),
    getUsdThbRate(db),
  ]);

  const replayed = [...ledgers].map(([id, ledger]) => {
    const errors = validateTransactions(ledger);
    return {
      id,
      ledger,
      errors,
      positions:
        errors.length === 0 ? computePositions(ledger).positions : null,
    };
  });
  // One quotes query for every symbol held in any of the portfolios.
  const symbols = [
    ...new Set(
      replayed.flatMap((r) =>
        (r.positions ?? []).filter((p) => p.shares > 0).map((p) => p.symbol),
      ),
    ),
  ];
  const market = await listQuotes(db, symbols);
  const { quotes, source } = resolveQuotes(symbols, manual, market);
  const thisMonth = bangkokToday().slice(0, 7);

  const build = (ledger: Transaction[], positions: Position[]) => {
    // No cached FX yet: the newest trade's rate is the best estimate we have.
    // (Every ledger in the map has at least one row: it was grouped from rows.)
    const fxNow = fx?.rate ?? ledger[0]!.usdThb;
    const holdings = computeHoldings(positions, quotes, securities, fxNow);
    return {
      status: "ok" as const,
      ledger,
      securities,
      manual,
      fx,
      market,
      source,
      fxNow,
      holdings,
      summary: computeSummary(holdings, positions, fxNow),
      monthly: monthlyInvested(ledger, thisMonth),
    };
  };

  return new Map(
    replayed.map(({ id, ledger, errors, positions }) => [
      id,
      positions
        ? build(ledger, positions)
        : {
            status: "invalid" as const,
            ledger,
            securities,
            manual,
            errors,
          },
    ]),
  );
}

export type LoadedPortfolio = NonNullable<
  ReturnType<Awaited<ReturnType<typeof loadPortfolios>>["get"]>
>;

/** One portfolio (see loadPortfolios); null when it has no transactions yet. */
export async function loadPortfolio(db: Db, portfolioId: string) {
  return (await loadPortfolios(db, portfolioId)).get(portfolioId) ?? null;
}
