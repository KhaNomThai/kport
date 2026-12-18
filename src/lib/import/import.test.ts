import { describe, expect, it } from "vitest";
import type { Transaction } from "@/types/portfolio";
import { parseImportCsv } from "./parse";
import { buildPreview } from "./preview";

// Made-up trades in the Google Sheet export shape: currency symbols, thousands
// separators, a quoted name with a comma, extra columns, a blank row.
const SHEET = `Date,Type,Symbol,Exchange,Name,Quantity,Price (USD),Amount (USD),USD/THB on trade date,Amount (THB)
2025-01-02,Buy,VOO,NYSEARCA,"Vanguard S&P 500 ETF",2,"$1,050.50","$2,101.00",฿33.50,"฿70,383.50"
2025-01-03,BUY,BRK.B,NYSE,"Berkshire Hathaway, Inc.",0.1234567,$450.00,$55.56,฿33.60,"฿1,866.82"
,,,,,,,,,
2025-02-01,SELL,VOO,NYSEARCA,"Vanguard S&P 500 ETF",1,"$1,100.00","$1,100.00",฿34.00,"฿37,400.00"
`;

const KPORT = `date,type,symbol,exchange,name,quantity,price_usd,fee_usd,usd_thb
2025-01-02,BUY,QQQ,NASDAQ,Invesco QQQ,1.5,400,1.25,33.5
`;

/** What the ledger looks like after the preview's new rows are saved. */
const saved = (rows: ReturnType<typeof buildPreview>): Transaction[] =>
  rows
    .filter((r) => r.status === "new")
    .map((r, i) => ({ id: `db-${i}`, ...r.tx! }));

describe("parseImportCsv", () => {
  it("parses the Google Sheet format: $, ฿, commas, quoted names, blank rows", () => {
    const p = parseImportCsv(SHEET);
    expect(p.format).toBe("sheet");
    if (p.format !== "sheet") return;
    expect(p.rows).toHaveLength(3);
    expect(p.rows[0]?.input).toMatchObject({
      type: "BUY",
      symbol: "VOO",
      quantity: 2,
      priceUsd: 1050.5,
      feeUsd: 0,
      usdThb: 33.5,
    });
    expect(p.rows[1]?.input).toMatchObject({
      symbol: "BRK.B",
      name: "Berkshire Hathaway, Inc.",
      quantity: 0.1234567,
    });
  });

  it("parses the KPort format including fee", () => {
    const p = parseImportCsv(KPORT);
    expect(p.format).toBe("kport");
    if (p.format !== "kport") return;
    expect(p.rows[0]?.input).toMatchObject({ symbol: "QQQ", feeUsd: 1.25 });
  });

  it("parses the Tickers tab and strips a BOM", () => {
    const p = parseImportCsv(
      "\uFEFFSymbol,Asset type,Sector,What it is\nvoo,ETF,Broad market,S&P 500 index fund\nNVDA,Stock,,Chips\n",
    );
    expect(p).toEqual({
      format: "tickers",
      securities: [
        {
          symbol: "VOO",
          name: "S&P 500 index fund",
          assetType: "ETF",
          sector: "Broad market",
          exchange: "",
        },
        {
          symbol: "NVDA",
          name: "Chips",
          assetType: "Stock",
          sector: "Unknown",
          exchange: "",
        },
      ],
    });
  });

  it("Tickers: drops rows that aren't a ticker and cuts long text", () => {
    const long = "x".repeat(300);
    const p = parseImportCsv(
      `Symbol,Asset type,Sector,What it is\n=HYPERLINK("http://x"),Stock,,evil\nVOO,ETF,${long},${long}\n`,
    );
    if (p.format !== "tickers") throw new Error("format");
    expect(p.securities.map((s) => s.symbol)).toEqual(["VOO"]);
    expect(p.securities[0]?.name).toHaveLength(100);
    expect(p.securities[0]?.sector).toHaveLength(60);
  });

  it("reports bad rows with their line number", () => {
    const p = parseImportCsv(
      KPORT +
        "02/01/2025,BUY,QQQ,,,1,400,,33\n2025-01-05,BUY,QQQ,,,0,400,,33\n",
    );
    if (p.format !== "kport") throw new Error("format");
    expect(p.rows[1]).toMatchObject({
      line: 3,
      error: expect.stringMatching(/YYYY-MM-DD/),
    });
    expect(p.rows[2]).toMatchObject({
      line: 4,
      error: expect.stringMatching(/Quantity/),
    });
  });

  it("rejects an unknown header", () => {
    expect(parseImportCsv("foo,bar\n1,2\n")).toMatchObject({ format: null });
  });
});

describe("buildPreview", () => {
  const rows = () => {
    const p = parseImportCsv(SHEET);
    if (p.format !== "sheet") throw new Error("format");
    return p.rows;
  };

  it("marks every valid row new on an empty ledger", () => {
    expect(buildPreview(rows(), []).map((r) => r.status)).toEqual([
      "new",
      "new",
      "new",
    ]);
  });

  it("importing the same file twice inserts 0 rows", () => {
    const first = buildPreview(rows(), []);
    const second = buildPreview(rows(), saved(first));
    expect(second.every((r) => r.status === "duplicate")).toBe(true);
  });

  it("flags a duplicate inside the same file", () => {
    const p = parseImportCsv(KPORT + KPORT.split("\n")[1] + "\n");
    if (p.format !== "kport") throw new Error("format");
    expect(buildPreview(p.rows, []).map((r) => r.status)).toEqual([
      "new",
      "duplicate",
    ]);
  });

  it("replays a day's rows in file order, the order they are saved in", () => {
    // Same day, SELL listed before the BUY that funds it: that's an oversell.
    const p = parseImportCsv(
      KPORT.split("\n")[0] +
        "\n2025-03-01,SELL,QQQ,,,1,410,,34\n2025-03-01,BUY,QQQ,,,1,400,,34\n",
    );
    if (p.format !== "kport") throw new Error("format");
    expect(buildPreview(p.rows, []).map((r) => r.status)).toEqual([
      "error",
      "new",
    ]);
  });

  it("marks an oversell as error and keeps the rest", () => {
    const p = parseImportCsv(
      KPORT +
        "2025-03-01,SELL,QQQ,,,5,410,,34\n2025-03-02,SELL,QQQ,,,1,410,,34\n",
    );
    if (p.format !== "kport") throw new Error("format");
    const preview = buildPreview(p.rows, []);
    expect(preview.map((r) => r.status)).toEqual(["new", "error", "new"]);
    expect(preview[1]?.reason).toMatch(/exceeds/);
  });
});
