import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  computeHoldings,
  computePositions,
  computeSummary,
  monthlyInvested,
} from "@/lib/calc";
import { parseImportCsv } from "@/lib/import/parse";
import type { Security, Transaction } from "@/types/portfolio";
import { BOM, holdingsCsv, transactionsCsv } from "./csv";
import { backupJson } from "./json";
import { buildWorkbook } from "./xlsx";

// Made-up trades: 7-decimal quantity, a fee, a name with a comma and a quote, Thai text.
const LEDGER: Transaction[] = [
  {
    id: "b",
    date: "2025-02-01",
    type: "SELL",
    symbol: "VOO",
    quantity: 0.5,
    priceUsd: 520.25,
    feeUsd: 0.5,
    usdThb: 34.1,
  },
  {
    id: "a",
    date: "2025-01-02",
    type: "BUY",
    symbol: "VOO",
    quantity: 1.2345678,
    priceUsd: 500.1,
    feeUsd: 1.25,
    usdThb: 33.55,
  },
  {
    id: "c",
    date: "2025-01-03",
    type: "BUY",
    symbol: "BRK.B",
    quantity: 0.1,
    priceUsd: 450,
    feeUsd: 0,
    usdThb: 33.6,
  },
];
const SECURITIES: Security[] = [
  {
    symbol: "VOO",
    name: 'Vanguard "S&P 500" ETF',
    assetType: "ETF",
    sector: "กองทุนดัชนี",
    exchange: "NYSEARCA",
  },
  {
    symbol: "BRK.B",
    name: "Berkshire Hathaway, Inc.",
    assetType: "Stock",
    sector: "Financials",
    exchange: "NYSE",
  },
];

/** Ledger rows without the db id, oldest first: what an import should rebuild. */
const expected = [...LEDGER]
  .sort((a, b) => a.date.localeCompare(b.date))
  .map(({ date, type, symbol, quantity, priceUsd, feeUsd, usdThb }) => ({
    date,
    type,
    symbol,
    quantity,
    priceUsd,
    feeUsd,
    usdThb,
  }));

describe("transactionsCsv", () => {
  const csv = transactionsCsv(LEDGER, SECURITIES);

  it("starts with a UTF-8 BOM so Excel shows Thai correctly", () => {
    expect(csv.startsWith(BOM)).toBe(true);
  });

  it("round-trips through the /import parser unchanged", () => {
    const p = parseImportCsv(csv);
    expect(p.format).toBe("kport");
    if (p.format !== "kport") return;
    expect(p.rows.every((r) => !r.error)).toBe(true);
    // toMatchObject ignores the extra name/exchange fields on each row.
    expect(p.rows.map((r) => r.input)).toMatchObject(expected);
    // Names with commas/quotes survive CSV escaping.
    expect(p.rows.map((r) => r.input?.name)).toContain(
      'Vanguard "S&P 500" ETF',
    );
  });
});

describe("formula injection", () => {
  it("escapes text cells Excel would run, and import strips the guard", () => {
    const evil = '=HYPERLINK("http://evil","x")';
    const ledger = [
      {
        id: "a",
        date: "2025-05-05",
        type: "BUY" as const,
        symbol: "VOO",
        quantity: 1,
        priceUsd: 500,
        feeUsd: 0,
        usdThb: 34,
      },
    ];
    const csv = transactionsCsv(ledger, [
      {
        symbol: "VOO",
        name: evil,
        assetType: "ETF",
        sector: "+cmd",
        exchange: "@X",
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK`);
    expect(csv).not.toMatch(/,=/);
    const p = parseImportCsv(csv);
    if (p.format !== "kport") throw new Error("format");
    expect(p.rows[0]?.input).toMatchObject({ name: evil, exchange: "@X" });
  });

  it("leaves negative numbers as numbers", () => {
    const [h] = computeHoldings(
      computePositions([
        {
          id: "a",
          date: "2025-01-01",
          type: "BUY",
          symbol: "VOO",
          quantity: 1,
          priceUsd: 500,
          feeUsd: 0,
          usdThb: 34,
        },
      ]).positions,
      [{ symbol: "VOO", price: 400, prevClose: 400, fetchedAt: "" }],
      [],
      34,
    );
    const row = holdingsCsv([h!]).split("\r\n")[1]!;
    expect(row).toContain(",-3400,"); // gain_thb, not '-3400
  });
});

describe("export order", () => {
  it("lists a day's trades in entry order, so re-import keeps the sequence", () => {
    const day = (id: string, type: "BUY" | "SELL", seq: number) => ({
      id,
      date: "2025-05-05",
      type,
      symbol: "VOO",
      quantity: 1,
      priceUsd: 500,
      feeUsd: 0,
      usdThb: 34,
      seq,
    });
    // Newest first, as listTransactions returns it.
    const ledger = [
      day("c", "BUY", 3),
      day("b", "SELL", 2),
      day("a", "BUY", 1),
    ];
    const csv = transactionsCsv(ledger, []);
    const types = csv
      .split("\n")
      .slice(1)
      .map((line) => line.split(",")[1]);
    expect(types).toEqual(["BUY", "SELL", "BUY"]);
    const backup = JSON.parse(
      backupJson({
        exportedAt: "",
        portfolios: [],
        securities: [],
        transactions: ledger,
        manualPrices: [],
      }),
    ) as { transactions: { id: string }[] };
    expect(backup.transactions.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("backupJson", () => {
  it("round-trips transactions, securities and manual prices", () => {
    const json = backupJson({
      exportedAt: "2026-12-18T00:00:00.000Z",
      portfolios: [{ name: "MyPort", baseCurrency: "THB" }],
      securities: SECURITIES,
      transactions: LEDGER,
      manualPrices: [{ symbol: "VOO", price: 530, prevClose: null }],
    });
    const p = parseImportCsv(json);
    expect(p.format).toBe("backup");
    if (p.format !== "backup") return;
    expect(p.securities).toEqual(SECURITIES);
    expect(p.manualPrices).toEqual([
      { symbol: "VOO", price: 530, prevClose: null },
    ]);
    expect(
      p.rows.map((r) => r.input!).sort((a, b) => a.date.localeCompare(b.date)),
    ).toMatchObject(expected);
  });

  it("rejects JSON that is not a KPort backup", () => {
    expect(parseImportCsv('{"app":"Other"}').format).toBeNull();
    expect(parseImportCsv("{not json").format).toBeNull();
  });

  it("flags a bad row without rejecting the whole file", () => {
    const json = backupJson({
      exportedAt: "",
      portfolios: [],
      securities: [],
      transactions: [{ ...LEDGER[1]!, quantity: -1 }],
      manualPrices: [],
    });
    const p = parseImportCsv(json);
    expect(p.format === "backup" && p.rows[0]?.error).toBeTruthy();
  });
});

describe("holdingsCsv + buildWorkbook", () => {
  const { positions } = computePositions(LEDGER);
  const quotes = [
    { symbol: "VOO", price: 540, prevClose: 535, fetchedAt: "" },
    { symbol: "BRK.B", price: 460, prevClose: 455, fetchedAt: "" },
  ];
  const holdings = computeHoldings(positions, quotes, SECURITIES, 34);
  const summary = computeSummary(holdings, positions, 34);

  it("holdings CSV has one row per open holding plus a header", () => {
    const lines = holdingsCsv(holdings).trimEnd().split(/\r?\n/);
    expect(lines).toHaveLength(1 + holdings.length);
    expect(lines[0]).toBe(
      BOM +
        "symbol,name,asset_type,sector,shares,avg_cost_usd,price_usd,prev_close_usd,cost_usd,cost_thb,value_usd,value_thb,gain_thb,gain_pct,weight_pct",
    );
  });

  it("workbook has the 3 sheets with real numbers, not strings", () => {
    const bytes = buildWorkbook({
      summary,
      holdings,
      ledger: LEDGER,
      securities: SECURITIES,
      monthly: monthlyInvested(LEDGER, "2025-02"),
      fxNow: 34,
      date: "2026-12-18",
    });
    const wb = XLSX.read(bytes, { type: "array" });
    expect(wb.SheetNames).toEqual(["Summary", "Holdings", "Transactions"]);

    const value = wb.Sheets.Summary!.B2!;
    expect(value.t).toBe("n");
    expect(value.v).toBeCloseTo(summary.valueThb, 6);

    const tx = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets.Transactions!,
    );
    expect(tx).toHaveLength(LEDGER.length);
    expect(tx[0]).toMatchObject({
      Date: "2025-01-02",
      Quantity: 1.2345678,
      "Price (USD)": 500.1,
    });
  });
});
