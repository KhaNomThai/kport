import type { Holding, Position, Quote, Security } from "@/types/portfolio";
import { D, safeDiv, ZERO } from "./decimal";

/**
 * Open positions + market data → Holdings rows. Missing quote: price falls back
 * to avg cost (hasQuote=false) so the row still shows, with only its FX gain.
 */
export function computeHoldings(
  positions: readonly Position[],
  quotes: readonly Quote[],
  securities: readonly Security[],
  fxNow: number,
): Holding[] {
  const quoteBy = new Map(quotes.map((q) => [q.symbol, q]));
  const securityBy = new Map(securities.map((s) => [s.symbol, s]));
  const fx = new D(fxNow);

  const rows = positions
    .filter((p) => p.shares > 0)
    .map((p) => {
      const shares = new D(p.shares);
      const costUsd = new D(p.costUsd);
      const costThb = new D(p.costThb);
      const avgCostUsd = costUsd.div(shares);
      const quote = quoteBy.get(p.symbol);
      const price = quote ? new D(quote.price) : avgCostUsd;
      const prevClose = quote ? new D(quote.prevClose) : price;
      const valueUsd = shares.mul(price);
      const valueThb = valueUsd.mul(fx);
      return {
        p,
        shares,
        costUsd,
        costThb,
        avgCostUsd,
        quote,
        price,
        prevClose,
        valueUsd,
        valueThb,
      };
    });

  const totalThb = rows.reduce((sum, r) => sum.add(r.valueThb), ZERO);

  return rows.map((r): Holding => {
    const sec = securityBy.get(r.p.symbol);
    const unrealizedUsd = r.valueUsd.sub(r.costUsd);
    const unrealizedThb = r.valueThb.sub(r.costThb);
    return {
      symbol: r.p.symbol,
      name: sec?.name ?? r.p.symbol,
      assetType: sec?.assetType ?? "Unknown",
      sector: sec?.sector ?? "Unknown",
      exchange: sec?.exchange ?? "",
      shares: r.p.shares,
      costUsd: r.p.costUsd,
      costThb: r.p.costThb,
      avgCostUsd: r.avgCostUsd.toNumber(),
      avgCostThb: r.costThb.div(r.shares).toNumber(),
      priceUsd: r.price.toNumber(),
      prevCloseUsd: r.prevClose.toNumber(),
      hasQuote: r.quote !== undefined,
      valueUsd: r.valueUsd.toNumber(),
      valueThb: r.valueThb.toNumber(),
      unrealizedUsd: unrealizedUsd.toNumber(),
      unrealizedThb: unrealizedThb.toNumber(),
      returnUsdPct: safeDiv(unrealizedUsd, r.costUsd).toNumber(),
      returnThbPct: safeDiv(unrealizedThb, r.costThb).toNumber(),
      todayThb: r.shares.mul(r.price.sub(r.prevClose)).mul(fx).toNumber(),
      todayPct: safeDiv(r.price.sub(r.prevClose), r.prevClose).toNumber(),
      weight: safeDiv(r.valueThb, totalThb).toNumber(),
    };
  });
}
