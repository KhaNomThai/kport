import type {
  AllocationSlice,
  Holding,
  PortfolioSummary,
  Position,
} from "@/types/portfolio";
import { D, type Dec, safeDiv, ZERO } from "./decimal";

const sum = <T>(items: readonly T[], pick: (x: T) => number): Dec =>
  items.reduce((acc, x) => acc.add(pick(x)), ZERO);

function allocate(
  holdings: readonly Holding[],
  key: (h: Holding) => string,
): AllocationSlice[] {
  const groups = new Map<string, Dec>();
  for (const h of holdings)
    groups.set(key(h), (groups.get(key(h)) ?? ZERO).add(h.valueThb));
  const total = sum(holdings, (h) => h.valueThb);
  return [...groups.entries()]
    .map(([k, v]) => ({
      key: k,
      valueThb: v.toNumber(),
      weight: safeDiv(v, total).toNumber(),
    }))
    .sort((a, b) => b.valueThb - a.valueThb);
}

/** Portfolio-level totals. Realized comes from positions so closed symbols count too. */
export function computeSummary(
  holdings: readonly Holding[],
  positions: readonly Position[],
  fxNow: number,
): PortfolioSummary {
  const fx = new D(fxNow);
  const valueUsd = sum(holdings, (h) => h.valueUsd);
  const costUsd = sum(holdings, (h) => h.costUsd);
  const costThb = sum(holdings, (h) => h.costThb);
  // Derive THB value from the USD total so the price/FX split below adds up exactly.
  const valueThb = valueUsd.mul(fx);
  const unrealizedThb = valueThb.sub(costThb);
  const todayThb = sum(holdings, (h) => h.todayThb);
  const realizedThb = sum(positions, (p) => p.realizedThb);
  const investedThb = sum(positions, (p) => p.investedThb);
  const totalGainThb = unrealizedThb.add(realizedThb);

  return {
    holdingsCount: holdings.length,
    valueUsd: valueUsd.toNumber(),
    valueThb: valueThb.toNumber(),
    costUsd: costUsd.toNumber(),
    costThb: costThb.toNumber(),
    unrealizedUsd: valueUsd.sub(costUsd).toNumber(),
    unrealizedThb: unrealizedThb.toNumber(),
    gainFromPriceThb: valueUsd.sub(costUsd).mul(fx).toNumber(),
    gainFromFxThb: costUsd.mul(fx).sub(costThb).toNumber(),
    todayThb: todayThb.toNumber(),
    todayPct: safeDiv(todayThb, valueThb.sub(todayThb)).toNumber(),
    returnThbPct: safeDiv(unrealizedThb, costThb).toNumber(),
    returnUsdPct: safeDiv(valueUsd.sub(costUsd), costUsd).toNumber(),
    realizedUsd: sum(positions, (p) => p.realizedUsd).toNumber(),
    realizedThb: realizedThb.toNumber(),
    investedThb: investedThb.toNumber(),
    totalGainThb: totalGainThb.toNumber(),
    totalGainPct: safeDiv(totalGainThb, investedThb).toNumber(),
    avgBuyFx: safeDiv(costThb, costUsd).toNumber(),
    allocationBySector: allocate(holdings, (h) => h.sector),
    allocationByAssetType: allocate(holdings, (h) => h.assetType),
  };
}

export interface CombinedTotals {
  valueThb: number;
  costThb: number;
  unrealizedThb: number;
  realizedThb: number;
  todayThb: number;
  todayPct: number;
  returnThbPct: number;
}

/**
 * Totals across portfolios. Each portfolio keeps its own average cost, so the
 * totals are sums of per-portfolio summaries, not one replay of all trades
 * mixed together (that would blend the average costs and move realized gains).
 */
export function combineSummaries(
  list: readonly PortfolioSummary[],
): CombinedTotals {
  const valueThb = sum(list, (s) => s.valueThb);
  const costThb = sum(list, (s) => s.costThb);
  const todayThb = sum(list, (s) => s.todayThb);
  const unrealizedThb = sum(list, (s) => s.unrealizedThb);
  return {
    valueThb: valueThb.toNumber(),
    costThb: costThb.toNumber(),
    unrealizedThb: unrealizedThb.toNumber(),
    realizedThb: sum(list, (s) => s.realizedThb).toNumber(),
    todayThb: todayThb.toNumber(),
    todayPct: safeDiv(todayThb, valueThb.sub(todayThb)).toNumber(),
    returnThbPct: safeDiv(unrealizedThb, costThb).toNumber(),
  };
}
