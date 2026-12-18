import { z } from "zod";

/**
 * Transaction form input, shared by the browser form (instant feedback) and
 * the Server Action (the real gate: anyone can POST to an action directly).
 * Form values arrive as strings, so numbers are coerced.
 */
export const TransactionInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  type: z.enum(["BUY", "SELL"]),
  symbol: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9.\-]{1,15}$/, "Symbol: 1–15 letters, digits, '.' or '-'"),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  priceUsd: z.coerce.number().positive("Price must be greater than 0"),
  feeUsd: z.coerce.number().min(0, "Fee cannot be negative").default(0),
  usdThb: z.coerce.number().positive("USD/THB must be greater than 0"),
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

/** Empty form fields mean "not given", so Zod defaults apply. */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form) if (typeof v === "string" && v !== "") out[k] = v;
  return out;
}
