import Papa from "papaparse";
import { ledgerOrder } from "@/lib/calc";
import type { Holding, Security, Transaction } from "@/types/portfolio";

/** Byte-order mark: tells Excel the file is UTF-8, so Thai text isn't garbled. */
export const BOM = "\uFEFF";

/**
 * Text starting with = + - @ gets a leading ' so Excel shows it instead of
 * running it as a formula: names and sectors come from imported files.
 * Numbers are left alone. The /import parser strips the ' again.
 */
const UNPARSE = { escapeFormulae: true };

/** Same columns the /import "kport" format reads, so the file round-trips. */
export const TRANSACTION_COLUMNS = [
  "date",
  "type",
  "symbol",
  "exchange",
  "name",
  "quantity",
  "price_usd",
  "fee_usd",
  "usd_thb",
] as const;

/**
 * Replay order (oldest first, entry order within a day), so re-importing the
 * file keeps a same-day sell-then-buy in sequence. Numbers stay full
 * precision (String(n) round-trips).
 */
export function transactionsCsv(
  ledger: readonly Transaction[],
  securities: readonly Security[],
): string {
  const sec = new Map(securities.map((s) => [s.symbol, s]));
  const rows = [...ledger]
    .sort(ledgerOrder)
    .map((t) => [
      t.date,
      t.type,
      t.symbol,
      sec.get(t.symbol)?.exchange ?? "",
      sec.get(t.symbol)?.name ?? "",
      t.quantity,
      t.priceUsd,
      t.feeUsd,
      t.usdThb,
    ]);
  return BOM + Papa.unparse([[...TRANSACTION_COLUMNS], ...rows], UNPARSE);
}

export function holdingsCsv(holdings: readonly Holding[]): string {
  const header = [
    "symbol",
    "name",
    "asset_type",
    "sector",
    "shares",
    "avg_cost_usd",
    "price_usd",
    "prev_close_usd",
    "cost_usd",
    "cost_thb",
    "value_usd",
    "value_thb",
    "gain_thb",
    "gain_pct",
    "weight_pct",
  ];
  const rows = holdings.map((h) => [
    h.symbol,
    h.name,
    h.assetType,
    h.sector,
    h.shares,
    h.avgCostUsd,
    h.priceUsd,
    h.prevCloseUsd,
    h.costUsd,
    h.costThb,
    h.valueUsd,
    h.valueThb,
    h.unrealizedThb,
    h.returnThbPct * 100,
    h.weight * 100,
  ]);
  return BOM + Papa.unparse([header, ...rows], UNPARSE);
}
