/**
 * Shared domain types. Money/share values are plain `number` at the boundary
 * (what the database and UI use); the calc engine converts to Decimal inside.
 * Percent-like fields (weight, returnThbPct, ...) are FRACTIONS: 0.092 = 9.2%.
 */

export type TransactionType = "BUY" | "SELL";
export type AssetType = "Stock" | "ETF";

/** One row of the ledger — the single source of truth. */
export interface Transaction {
  id: string;
  /** Trade date as recorded, "YYYY-MM-DD". Never parsed through UTC. */
  date: string;
  type: TransactionType;
  symbol: string;
  /** Fractional shares, up to 7+ decimals. */
  quantity: number;
  priceUsd: number;
  feeUsd: number;
  /** USD→THB rate on the trade date. */
  usdThb: number;
  /**
   * Entry order, which stands for the order within a day (only dates are
   * recorded). Missing for a row not saved yet: it sorts after saved ones.
   */
  seq?: number;
}

export interface Security {
  symbol: string;
  name: string;
  assetType: AssetType;
  sector: string;
  exchange: string;
}

export interface Quote {
  symbol: string;
  price: number;
  prevClose: number;
  /** ISO timestamp of when the quote was fetched (for "last updated" UI). */
  fetchedAt: string;
}

/** Running average-cost state of one symbol after replaying all its transactions. */
export interface Position {
  symbol: string;
  /** 0 when the position is closed (everything sold). */
  shares: number;
  /** Remaining cost basis, including buy fees. */
  costUsd: number;
  costThb: number;
  /** Lifetime realized P&L from SELLs. */
  realizedUsd: number;
  realizedThb: number;
  /** Every BUY ever (fees included) at its trade-date FX; selling doesn't reduce it. */
  investedThb: number;
  buyCount: number;
  sellCount: number;
}

export interface RealizedGain {
  usd: number;
  thb: number;
}

export interface PositionsResult {
  /** One entry per symbol ever traded (closed positions included), sorted by symbol. */
  positions: Position[];
  /** Realized gain of each SELL, keyed by transaction id (for the transactions table). */
  realizedBySell: Record<string, RealizedGain>;
}

export interface ValidationError {
  transactionId: string;
  message: string;
}

/** An open position enriched with market data — one row of the Holdings table. */
export interface Holding {
  symbol: string;
  name: string;
  /** "Unknown" when the symbol has no Security record yet. */
  assetType: AssetType | "Unknown";
  sector: string;
  exchange: string;
  shares: number;
  costUsd: number;
  costThb: number;
  avgCostUsd: number;
  /** Average cost per share in THB (at the FX rates of each buy). */
  avgCostThb: number;
  priceUsd: number;
  prevCloseUsd: number;
  /** false → no quote available; price fell back to avg cost (gain shows 0). */
  hasQuote: boolean;
  valueUsd: number;
  valueThb: number;
  unrealizedUsd: number;
  unrealizedThb: number;
  returnUsdPct: number;
  returnThbPct: number;
  todayThb: number;
  /** Price change vs previous close. */
  todayPct: number;
  /** Share of total portfolio value (THB). */
  weight: number;
}

export interface AllocationSlice {
  key: string;
  valueThb: number;
  weight: number;
}

export interface PortfolioSummary {
  holdingsCount: number;
  valueUsd: number;
  valueThb: number;
  costUsd: number;
  costThb: number;
  unrealizedUsd: number;
  unrealizedThb: number;
  /** (valueUsd − costUsd) × fxNow — what the stocks themselves did. */
  gainFromPriceThb: number;
  /** costUsd × fxNow − costThb — what the USD/THB move did. Sums with the above to unrealizedThb. */
  gainFromFxThb: number;
  todayThb: number;
  /** todayThb relative to yesterday's value. */
  todayPct: number;
  returnThbPct: number;
  returnUsdPct: number;
  realizedUsd: number;
  realizedThb: number;
  /** All money put in: the sum of every BUY in THB, sold or still held. */
  investedThb: number;
  /** unrealizedThb + realizedThb: everything gained, held or sold. */
  totalGainThb: number;
  /** totalGainThb / investedThb. Over all money put in, so big sells don't inflate it. */
  totalGainPct: number;
  /** costThb / costUsd: the average USD/THB rate paid for the open holdings. */
  avgBuyFx: number;
  /** Sorted by value, largest first. */
  allocationBySector: AllocationSlice[];
  allocationByAssetType: AllocationSlice[];
}

export interface MonthlyInvested {
  /** "YYYY-MM" */
  month: string;
  amountThb: number;
}
