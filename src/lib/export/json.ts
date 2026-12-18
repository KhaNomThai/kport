import { z } from "zod";
import { ledgerOrder } from "@/lib/calc";
import type { TxRow } from "@/lib/import/parse";
import type { ManualPrice } from "@/lib/prices/resolve";
import { TransactionInput } from "@/lib/transactions/schema";
import type { Security, Transaction } from "@/types/portfolio";

export interface Backup {
  app: "KPort";
  version: 1;
  exportedAt: string;
  portfolios: { name: string; baseCurrency: string }[];
  securities: Security[];
  transactions: Transaction[];
  manualPrices: Omit<ManualPrice, "updatedAt">[];
}

/**
 * Transactions in replay order: a restore inserts them in array order, which
 * becomes their order within each day.
 */
export function backupJson(data: Omit<Backup, "app" | "version">): string {
  const backup: Backup = {
    app: "KPort",
    version: 1,
    ...data,
    transactions: [...data.transactions].sort(ledgerOrder),
  };
  return JSON.stringify(backup, null, 2);
}

// The file is user-supplied, so every field is validated before it is trusted.
const BackupSchema = z.object({
  app: z.literal("KPort"),
  version: z.literal(1),
  securities: z.array(
    z.object({
      symbol: z.string().trim().toUpperCase().min(1).max(15),
      name: z.string().max(100),
      assetType: z.enum(["Stock", "ETF"]),
      sector: z.string().max(60),
      exchange: z.string().max(20),
    }),
  ),
  // Rows are checked one by one below, so one bad row doesn't reject the file.
  transactions: z.array(z.record(z.string(), z.unknown())),
  manualPrices: z.array(
    z.object({
      symbol: z.string().trim().toUpperCase().min(1).max(15),
      price: z.number().positive(),
      prevClose: z.number().positive().nullable(),
    }),
  ),
});

export type ParsedBackup =
  | {
      format: "backup";
      rows: TxRow[];
      securities: Security[];
      manualPrices: Omit<ManualPrice, "updatedAt">[];
    }
  | { format: null; error: string };

export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { format: null, error: "The file is not valid JSON." };
  }
  const parsed = BackupSchema.safeParse(raw);
  if (!parsed.success)
    return {
      format: null,
      error:
        `Not a KPort backup: ${parsed.error.issues[0]?.path.join(".") || "file"} ${parsed.error.issues[0]?.message ?? ""}`.trim(),
    };

  const { securities, transactions, manualPrices } = parsed.data;
  const sec = new Map(securities.map((s) => [s.symbol, s]));
  // "line" = position in the transactions array (1-based), for error messages.
  const rows = transactions.map((t, i): TxRow => {
    const r = TransactionInput.safeParse(t);
    if (!r.success)
      return {
        line: i + 1,
        error: r.error.issues[0]?.message ?? "Invalid row",
      };
    const s = sec.get(r.data.symbol);
    return {
      line: i + 1,
      input: { ...r.data, name: s?.name ?? "", exchange: s?.exchange ?? "" },
    };
  });
  return { format: "backup", rows, securities, manualPrices };
}
