import type { Quote } from "@/types/portfolio";

export type PriceSource = "manual" | "market" | "none";

export interface ManualPrice {
  symbol: string;
  price: number;
  prevClose: number | null;
  updatedAt: string;
}

/**
 * Picks the price used for each symbol: manual override → cached market quote
 * → none (computeHoldings then falls back to avg cost and the UI flags it).
 */
export function resolveQuotes(
  symbols: readonly string[],
  manual: readonly ManualPrice[],
  market: readonly Quote[],
): { quotes: Quote[]; source: Record<string, PriceSource> } {
  const manualBy = new Map(manual.map((m) => [m.symbol, m]));
  const marketBy = new Map(market.map((q) => [q.symbol, q]));
  const quotes: Quote[] = [];
  const source: Record<string, PriceSource> = {};

  for (const symbol of symbols) {
    const m = manualBy.get(symbol);
    const q = marketBy.get(symbol);
    if (m) {
      // No prev close given: assume unchanged today rather than inventing a move.
      quotes.push({
        symbol,
        price: m.price,
        prevClose: m.prevClose ?? m.price,
        fetchedAt: m.updatedAt,
      });
      source[symbol] = "manual";
    } else if (q) {
      quotes.push(q);
      source[symbol] = "market";
    } else {
      source[symbol] = "none";
    }
  }
  return { quotes, source };
}
