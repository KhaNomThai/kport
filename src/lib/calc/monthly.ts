import type { MonthlyInvested, Transaction } from "@/types/portfolio";
import { D, type Dec, ZERO } from "./decimal";

// "YYYY-MM" ↔ month counter. Pure string/int maths: no Date, so no timezone shifts.
const toIndex = (month: string) =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const fromIndex = (i: number) =>
  `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

/**
 * THB put in per month (BUY amount incl. fee × trade FX), zero-filled from the
 * first buy month to endMonth ("YYYY-MM", passed in to keep this pure).
 */
export function monthlyInvested(
  transactions: readonly Transaction[],
  endMonth: string,
): MonthlyInvested[] {
  const totals = new Map<number, Dec>();
  for (const t of transactions) {
    if (t.type !== "BUY") continue;
    const i = toIndex(t.date);
    const thb = new D(t.quantity).mul(t.priceUsd).add(t.feeUsd).mul(t.usdThb);
    totals.set(i, (totals.get(i) ?? ZERO).add(thb));
  }
  if (totals.size === 0) return [];

  const months = [...totals.keys()];
  const first = Math.min(...months);
  const last = Math.max(toIndex(endMonth), ...months);
  const result: MonthlyInvested[] = [];
  for (let i = first; i <= last; i++) {
    result.push({
      month: fromIndex(i),
      amountThb: (totals.get(i) ?? ZERO).toNumber(),
    });
  }
  return result;
}
