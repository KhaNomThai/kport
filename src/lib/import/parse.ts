import Papa from "papaparse";
import { type ParsedBackup, parseBackup } from "@/lib/export/json";
import { TransactionInput } from "@/lib/transactions/schema";
import type { AssetType, Security } from "@/types/portfolio";

/**
 * Pure CSV parsing for /import. Three formats, detected by their headers:
 *  - "sheet":   Google Sheet "Transactions" tab (Date, Type, Symbol, ..., Price (USD), USD/THB on trade date)
 *  - "kport":   KPort's own export (date, type, symbol, ..., price_usd, fee_usd, usd_thb)
 *  - "tickers": Google Sheet "Tickers" tab (Symbol, Asset type, Sector, What it is)
 * plus "backup": KPort's JSON backup, detected by a leading "{".
 */

export type CsvFormat = "sheet" | "kport" | "tickers" | "backup";

export interface TxRow {
  /** 1-based line in the file (header = line 1), for error messages. */
  line: number;
  input?: TransactionInput & { name: string; exchange: string };
  error?: string;
}

export type ParsedCsv =
  | { format: "sheet" | "kport"; rows: TxRow[] }
  | { format: "tickers"; securities: Security[] }
  | ParsedBackup;

// Header aliases per field, lower-cased. First match wins.
const COLUMNS = {
  date: ["date"],
  type: ["type"],
  symbol: ["symbol"],
  exchange: ["exchange"],
  name: ["name"],
  quantity: ["quantity"],
  priceUsd: ["price (usd)", "price_usd"],
  feeUsd: ["fee (usd)", "fee_usd", "fee"],
  usdThb: ["usd/thb on trade date", "usd_thb"],
  assetType: ["asset type", "asset_type"],
  sector: ["sector"],
  whatItIs: ["what it is"],
} as const;
type Field = keyof typeof COLUMNS;

/** "$1,234.50" / "฿ 32.48" → "1234.50". Zod then coerces and validates it. */
const cleanNumber = (s: string) => s.replace(/[$฿,\s]/g, "");

export function parseImportCsv(text: string): ParsedCsv {
  if (text.trimStart().startsWith("{")) return parseBackup(text);
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy", // also drops rows that are only commas/spaces
  });
  const [header, ...body] = data;
  if (!header) return { format: null, error: "The file is empty." };

  const names = header.map((h) => h.trim().toLowerCase());
  const index = {} as Partial<Record<Field, number>>;
  for (const field of Object.keys(COLUMNS) as Field[]) {
    const i = names.findIndex((n) =>
      (COLUMNS[field] as readonly string[]).includes(n),
    );
    if (i >= 0) index[field] = i;
  }
  const cell = (r: string[], f: Field) => {
    const i = index[f];
    return i === undefined ? "" : (r[i] ?? "").trim();
  };

  if (
    index.symbol !== undefined &&
    index.assetType !== undefined &&
    index.quantity === undefined
  ) {
    const securities = body
      .map((r): Security => ({
        symbol: cell(r, "symbol").toUpperCase(),
        name: cell(r, "whatItIs") || cell(r, "name"),
        assetType: (/etf/i.test(cell(r, "assetType"))
          ? "ETF"
          : "Stock") as AssetType,
        sector: cell(r, "sector") || "Unknown",
        exchange: cell(r, "exchange").toUpperCase(),
      }))
      .filter((s) => s.symbol !== "");
    return { format: "tickers", securities };
  }

  const required: Field[] = [
    "date",
    "type",
    "symbol",
    "quantity",
    "priceUsd",
    "usdThb",
  ];
  const missing = required.filter((f) => index[f] === undefined);
  if (missing.length > 0) {
    return {
      format: null,
      error: `Unrecognised CSV: missing column(s) ${missing.map((f) => COLUMNS[f][0]).join(", ")}.`,
    };
  }

  const rows = body.map((r, i): TxRow => {
    const line = i + 2;
    const parsed = TransactionInput.safeParse({
      date: cell(r, "date"),
      type: cell(r, "type").toUpperCase(),
      symbol: cell(r, "symbol"),
      quantity: cleanNumber(cell(r, "quantity")),
      priceUsd: cleanNumber(cell(r, "priceUsd")),
      feeUsd: cleanNumber(cell(r, "feeUsd")) || undefined,
      usdThb: cleanNumber(cell(r, "usdThb")),
    });
    if (!parsed.success) {
      return { line, error: parsed.error.issues[0]?.message ?? "Invalid row" };
    }
    return {
      line,
      input: {
        ...parsed.data,
        name: cell(r, "name"),
        exchange: cell(r, "exchange").toUpperCase(),
      },
    };
  });
  return { format: names.includes("price_usd") ? "kport" : "sheet", rows };
}
