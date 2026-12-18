import { computePositions, validateTransactions } from "@/lib/calc";
import type { Transaction } from "@/types/portfolio";

/** A pending change to the ledger: create (no existing row), update, or delete. */
export type LedgerChange =
  { kind: "upsert"; tx: Transaction } | { kind: "delete"; id: string };

export function applyChange(
  ledger: readonly Transaction[],
  change: LedgerChange,
): Transaction[] {
  const id = change.kind === "delete" ? change.id : change.tx.id;
  const rest = ledger.filter((t) => t.id !== id);
  return change.kind === "delete" ? rest : [...rest, change.tx];
}

/**
 * Re-validates the WHOLE ledger after the change, not just the changed row:
 * editing or deleting an old BUY can make a later SELL oversell.
 * Returns a user-facing error, or null when the change is safe.
 * Errors the ledger already had don't block it (the save race can leave one):
 * otherwise a broken ledger could never be edited back into shape.
 */
export function checkLedgerChange(
  ledger: readonly Transaction[],
  change: LedgerChange,
): string | null {
  const changedId = change.kind === "delete" ? change.id : change.tx.id;
  const broken = new Set(
    validateTransactions(ledger).map((e) => e.transactionId),
  );
  const errors = validateTransactions(applyChange(ledger, change)).filter(
    (e) => e.transactionId === changedId || !broken.has(e.transactionId),
  );
  const [first] = errors;
  if (!first) return null;
  const own = errors.find((e) => e.transactionId === changedId);
  if (own) return own.message;
  // The changed row is fine but breaks another one (e.g. a later SELL).
  const other = ledger.find((t) => t.id === first.transactionId);
  return other
    ? `This change would break the ${other.type} of ${other.symbol} on ${other.date}: ${first.message}`
    : first.message;
}

/** Shares of `symbol` held at the end of `date`, ignoring the row being edited. */
export function sharesHeld(
  ledger: readonly Transaction[],
  symbol: string,
  date: string,
  excludeId?: string,
): number {
  const before = ledger.filter(
    (t) => t.symbol === symbol && t.date <= date && t.id !== excludeId,
  );
  // Removing an edited row can make the rest oversell: treat that as 0 held.
  if (validateTransactions(before).length > 0) return 0;
  return computePositions(before).positions[0]?.shares ?? 0;
}
