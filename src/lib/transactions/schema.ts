import { z } from "zod";

/**
 * A money/share amount saved in a numeric(p, dp) column. Rounded to the
 * column's decimals here, so the ledger check sees exactly what Postgres
 * stores (it would round silently, after the check), and capped well below
 * the column's limit so an absurd value is a clear message, not a DB error.
 */
export const amount = (dp: number, max: number, label: string) =>
  z.coerce
    .number()
    .positive(`${label} must be greater than 0`)
    .max(max, `${label} is too large`)
    .transform((n) => Number(n.toFixed(dp)))
    .pipe(z.number().positive(`${label} is too small`));

/** Tickers as exchanges write them: BRK.B, BF-B. Never starts with '.' or '-'. */
export const Ticker = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9.\-]{0,14}$/,
    "Symbol: 1–15 letters, digits, '.' or '-'",
  );

/**
 * Transaction form input, shared by the browser form (instant feedback) and
 * the Server Action (the real gate: anyone can POST to an action directly).
 * Form values arrive as strings, so numbers are coerced. Decimals and caps
 * follow the columns: quantity numeric(20,10), price and fee numeric(20,6),
 * usd_thb numeric(12,6).
 */
export const TransactionInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  type: z.enum(["BUY", "SELL"]),
  symbol: Ticker,
  quantity: amount(10, 1e9, "Quantity"),
  priceUsd: amount(6, 1e9, "Price"),
  feeUsd: z.coerce
    .number()
    .min(0, "Fee cannot be negative")
    .max(1e9, "Fee is too large")
    .transform((n) => Number(n.toFixed(6)))
    .default(0),
  usdThb: amount(6, 1000, "USD/THB"),
});
export type TransactionInput = z.infer<typeof TransactionInput>;

/** Extra fields the form shows only when the symbol isn't in the user's securities yet. */
export const SecurityInput = z.object({
  name: z.string().trim().max(100).default(""),
  assetType: z.enum(["Stock", "ETF"]),
  sector: z
    .string()
    .trim()
    .max(60)
    .default("")
    .transform((s) => s || "Unknown"),
  exchange: z.string().trim().toUpperCase().max(20).default(""),
});
export type SecurityInput = z.infer<typeof SecurityInput>;

/**
 * A security from a file (Tickers CSV, JSON backup), with the form's limits.
 * Long names are cut rather than rejected: a sheet's "What it is" can be a
 * whole sentence.
 */
export const SecurityRow = z.object({
  symbol: Ticker,
  name: z
    .string()
    .trim()
    .transform((s) => s.slice(0, 100)),
  assetType: z.enum(["Stock", "ETF"]),
  sector: z
    .string()
    .trim()
    .transform((s) => s.slice(0, 60) || "Unknown"),
  exchange: z
    .string()
    .trim()
    .toUpperCase()
    .transform((s) => s.slice(0, 20)),
});

/** Empty form fields mean "not given", so Zod defaults apply. */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form) if (typeof v === "string" && v !== "") out[k] = v;
  return out;
}
