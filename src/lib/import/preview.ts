import { createHash } from "node:crypto";
import { validateTransactions } from "@/lib/calc";
import type { Transaction } from "@/types/portfolio";
import type { TxRow } from "./parse";

export type RowStatus = "new" | "duplicate" | "error";

/** Above any seq the database has handed out, so preview rows replay last. */
const AFTER_LEDGER = 2 ** 50;

export interface PreviewRow {
  line: number;
  status: RowStatus;
  reason?: string;
  hash?: string;
  tx?: TxRow["input"];
}

type HashFields = Pick<
  Transaction,
  "date" | "type" | "symbol" | "quantity" | "priceUsd"
>;

/**
 * Identity of a trade for duplicate detection. Numbers go through Number() so
 * "0.0584993" and "0.05849930" hash the same. Two genuinely identical trades on
 * one day would collide; that's the accepted trade-off of content hashing.
 */
export function importHash(t: HashFields): string {
  const key = [
    t.date,
    t.type,
    t.symbol,
    Number(t.quantity),
    Number(t.priceUsd),
  ].join("|");
  return createHash("sha256").update(key).digest("hex");
}

/**
 * Status per row: error (bad data or would oversell), duplicate (already in the
 * ledger, or earlier in this file), or new. Existing rows are hashed from their
 * values, so trades typed in by hand are caught too, not only earlier imports.
 */
export function buildPreview(
  rows: TxRow[],
  ledger: readonly Transaction[],
): PreviewRow[] {
  const seen = new Set(ledger.map(importHash));
  const preview: PreviewRow[] = rows.map((r) => {
    if (!r.input) return { line: r.line, status: "error", reason: r.error };
    const hash = importHash(r.input);
    if (seen.has(hash))
      return { line: r.line, status: "duplicate", hash, tx: r.input };
    seen.add(hash);
    return { line: r.line, status: "new", hash, tx: r.input };
  });

  // Replay existing + new rows; drop failing new rows until the rest is clean.
  // Each pass removes at least one row, so this ends. New rows go after the
  // ledger in file order, the seq the database will give them.
  for (;;) {
    const fresh = preview.filter((p) => p.status === "new");
    const candidate: Transaction[] = [
      ...ledger,
      ...fresh.map((p) => ({
        id: `line-${p.line}`,
        seq: AFTER_LEDGER + p.line,
        ...p.tx!,
      })),
    ];
    const errors = validateTransactions(candidate).filter((e) =>
      e.transactionId.startsWith("line-"),
    );
    if (errors.length === 0) return preview;
    for (const e of errors) {
      const row = fresh.find((p) => `line-${p.line}` === e.transactionId)!;
      row.status = "error";
      row.reason = e.message;
    }
  }
}
