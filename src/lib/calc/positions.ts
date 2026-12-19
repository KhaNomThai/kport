import type {
  Position,
  PositionsResult,
  RealizedGain,
  Transaction,
  ValidationError,
} from "@/types/portfolio";
import { D, type Dec, ZERO } from "./decimal";

/**
 * The order trades are replayed in: date, then entry order (`seq`) within the
 * day, so selling and buying back on one day keeps its real sequence. Rows
 * without a seq (not saved yet) go after saved ones; among themselves BUYs
 * first, then id, so the order is stable and repeatable.
 */
export function ledgerOrder(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1; // YYYY-MM-DD sorts as text
  const sa = a.seq ?? Infinity;
  const sb = b.seq ?? Infinity;
  if (sa !== sb) return sa < sb ? -1 : 1;
  if (a.type !== b.type) return a.type === "BUY" ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

interface State {
  shares: Dec;
  costUsd: Dec;
  costThb: Dec;
  realizedUsd: Dec;
  realizedThb: Dec;
  investedThb: Dec;
  buyCount: number;
  sellCount: number;
}

const emptyState = (): State => ({
  shares: ZERO,
  costUsd: ZERO,
  costThb: ZERO,
  realizedUsd: ZERO,
  realizedThb: ZERO,
  investedThb: ZERO,
  buyCount: 0,
  sellCount: 0,
});

/**
 * Replays the ledger with the AVERAGE COST method (see CLAUDE.md "Domain rules").
 * Throws on an oversell: run validateTransactions first for user-facing errors.
 */
export function computePositions(
  transactions: readonly Transaction[],
): PositionsResult {
  const states = new Map<string, State>();
  const realizedBySell: Record<string, RealizedGain> = {};

  for (const t of [...transactions].sort(ledgerOrder)) {
    const s = states.get(t.symbol) ?? emptyState();
    states.set(t.symbol, s);
    const q = new D(t.quantity);
    const gross = q.mul(t.priceUsd);

    if (t.type === "BUY") {
      const costUsd = gross.add(t.feeUsd); // fee is part of what the shares cost
      s.shares = s.shares.add(q);
      s.costUsd = s.costUsd.add(costUsd);
      const costThb = costUsd.mul(t.usdThb);
      s.costThb = s.costThb.add(costThb);
      s.investedThb = s.investedThb.add(costThb);
      s.buyCount += 1;
      continue;
    }

    if (q.gt(s.shares)) {
      throw new Error(
        `SELL ${t.id} of ${t.symbol} exceeds shares held (${s.shares.toString()})`,
      );
    }
    // Sold fraction takes the same fraction of the cost basis (USD and THB alike).
    const f = q.div(s.shares);
    const removedUsd = s.costUsd.mul(f);
    const removedThb = s.costThb.mul(f);
    const netUsd = gross.sub(t.feeUsd);
    const gainUsd = netUsd.sub(removedUsd);
    // THB proceeds use the FX on the SELL date; THB cost uses the FX of the buys.
    const gainThb = netUsd.mul(t.usdThb).sub(removedThb);

    s.realizedUsd = s.realizedUsd.add(gainUsd);
    s.realizedThb = s.realizedThb.add(gainThb);
    s.shares = s.shares.sub(q);
    s.costUsd = s.costUsd.sub(removedUsd);
    s.costThb = s.costThb.sub(removedThb);
    s.sellCount += 1;
    realizedBySell[t.id] = { usd: gainUsd.toNumber(), thb: gainThb.toNumber() };
  }

  const positions: Position[] = [...states.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([symbol, s]) => ({
      symbol,
      shares: s.shares.toNumber(),
      costUsd: s.costUsd.toNumber(),
      costThb: s.costThb.toNumber(),
      realizedUsd: s.realizedUsd.toNumber(),
      realizedThb: s.realizedThb.toNumber(),
      investedThb: s.investedThb.toNumber(),
      buyCount: s.buyCount,
      sellCount: s.sellCount,
    }));

  return { positions, realizedBySell };
}

/** Real calendar date in YYYY-MM-DD, checked without going through Date/UTC. */
function isValidDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][
    mo - 1
  ];
  return days !== undefined && d >= 1 && d <= days;
}

const positive = (n: number) => Number.isFinite(n) && n > 0;

/** Returns every problem found; an empty list means the ledger is safe to compute. */
export function validateTransactions(
  transactions: readonly Transaction[],
): ValidationError[] {
  const errors: ValidationError[] = [];
  const held = new Map<string, Dec>();

  for (const t of [...transactions].sort(ledgerOrder)) {
    const err = (message: string) =>
      errors.push({ transactionId: t.id, message });
    let ok = true;
    const check = (cond: boolean, message: string) => {
      if (!cond) {
        err(message);
        ok = false;
      }
    };
    check(
      isValidDate(t.date),
      `Invalid date "${t.date}" (expected YYYY-MM-DD)`,
    );
    check(t.symbol.trim() !== "", "Symbol is required");
    check(positive(t.quantity), "Quantity must be greater than 0");
    check(positive(t.priceUsd), "Price must be greater than 0");
    check(positive(t.usdThb), "USD/THB rate must be greater than 0");
    check(Number.isFinite(t.feeUsd) && t.feeUsd >= 0, "Fee cannot be negative");
    // Skip the holdings check for a broken row: its quantity can't be trusted.
    if (!ok) continue;

    const current = held.get(t.symbol) ?? ZERO;
    if (t.type === "BUY") {
      held.set(t.symbol, current.add(t.quantity));
    } else if (current.lt(t.quantity)) {
      err(
        `SELL of ${t.quantity} ${t.symbol} exceeds shares held on ${t.date} (${current.toString()})`,
      );
    } else {
      held.set(t.symbol, current.sub(t.quantity));
    }
  }
  return errors;
}

/**
 * Symbols with shares left in at least one ledger (one per portfolio), from
 * net quantity alone. Unlike computePositions it never throws, so one broken
 * ledger can't stop the price refresh for everyone else.
 */
export function heldSymbols(
  ledgers: Iterable<readonly Transaction[]>,
): string[] {
  const held = new Set<string>();
  for (const ledger of ledgers) {
    const net = new Map<string, Dec>();
    for (const t of ledger) {
      const q = net.get(t.symbol) ?? ZERO;
      net.set(
        t.symbol,
        t.type === "BUY" ? q.add(t.quantity) : q.sub(t.quantity),
      );
    }
    for (const [symbol, q] of net) if (q.gt(0)) held.add(symbol);
  }
  return [...held].sort();
}
