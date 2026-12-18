import * as XLSX from "xlsx";
import type {
  Holding,
  MonthlyInvested,
  PortfolioSummary,
  Security,
  Transaction,
} from "@/types/portfolio";

export interface WorkbookInput {
  summary: PortfolioSummary;
  holdings: readonly Holding[];
  ledger: readonly Transaction[];
  securities: readonly Security[];
  monthly: readonly MonthlyInvested[];
  fxNow: number;
  date: string;
}

type Cell = string | number;

/**
 * Sheet from rows, with column widths and Excel number formats per column
 * (by index). Values stay real numbers; only how Excel shows them changes.
 */
function sheet(
  rows: Cell[][],
  widths: number[],
  formats: Record<number, string> = {},
): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map((wch) => ({ wch }));
  for (let r = 1; r < rows.length; r++)
    for (const [c, z] of Object.entries(formats)) {
      const cell = ws[XLSX.utils.encode_cell({ r, c: Number(c) })] as
        XLSX.CellObject | undefined;
      if (cell?.t === "n") cell.z = z;
    }
  return ws;
}

const THB = "#,##0.00";
const USD = "#,##0.00";
const PCT = "0.00%";

export function buildWorkbook(d: WorkbookInput): Uint8Array {
  const s = d.summary;
  const wb = XLSX.utils.book_new();

  // Summary: label/value pairs, then the monthly series below.
  const kv: [string, number, string][] = [
    ["Market value (THB)", s.valueThb, THB],
    ["Market value (USD)", s.valueUsd, USD],
    ["Cost basis (THB)", s.costThb, THB],
    ["Cost basis (USD)", s.costUsd, USD],
    ["Unrealized gain (THB)", s.unrealizedThb, THB],
    ["  from stock prices", s.gainFromPriceThb, THB],
    ["  from exchange rate", s.gainFromFxThb, THB],
    ["Return (THB)", s.returnThbPct, PCT],
    ["Return (USD)", s.returnUsdPct, PCT],
    ["Today (THB)", s.todayThb, THB],
    ["Today %", s.todayPct, PCT],
    ["Realized gain (THB)", s.realizedThb, THB],
    ["USD/THB now", d.fxNow, "0.0000"],
    ["Avg buy FX", s.avgBuyFx, "0.0000"],
  ];
  const summaryRows: Cell[][] = [
    ["KPort summary", d.date],
    ...kv.map(([k, v]) => [k, v]),
    [],
    ["Month", "Invested (THB)"],
    ...d.monthly.map((m) => [m.month, m.amountThb]),
  ];
  const ws = sheet(summaryRows, [24, 16]);
  // Per-row formats here, since column B mixes THB, % and FX.
  kv.forEach(([, , z], i) => {
    const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c: 1 })] as
      XLSX.CellObject | undefined;
    if (cell) cell.z = z;
  });
  for (let i = 0; i < d.monthly.length; i++) {
    const cell = ws[XLSX.utils.encode_cell({ r: kv.length + 3 + i, c: 1 })] as
      XLSX.CellObject | undefined;
    if (cell) cell.z = THB;
  }
  XLSX.utils.book_append_sheet(wb, ws, "Summary");

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        [
          "Symbol",
          "Name",
          "Type",
          "Sector",
          "Shares",
          "Avg cost (USD)",
          "Price (USD)",
          "Today %",
          "Cost (THB)",
          "Value (THB)",
          "Gain (THB)",
          "Gain %",
          "Weight",
        ],
        ...d.holdings.map((h) => [
          h.symbol,
          h.name,
          h.assetType,
          h.sector,
          h.shares,
          h.avgCostUsd,
          h.priceUsd,
          h.todayPct,
          h.costThb,
          h.valueThb,
          h.unrealizedThb,
          h.returnThbPct,
          h.weight,
        ]),
      ],
      [8, 28, 7, 22, 12, 14, 12, 9, 13, 13, 13, 9, 9],
      {
        4: "0.0000",
        5: USD,
        6: USD,
        7: PCT,
        8: THB,
        9: THB,
        10: THB,
        11: PCT,
        12: PCT,
      },
    ),
    "Holdings",
  );

  const sec = new Map(d.securities.map((x) => [x.symbol, x]));
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        [
          "Date",
          "Type",
          "Symbol",
          "Name",
          "Quantity",
          "Price (USD)",
          "Fee (USD)",
          "USD/THB",
        ],
        ...[...d.ledger]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((t) => [
            t.date, // plain YYYY-MM-DD text: never goes through Date/UTC
            t.type,
            t.symbol,
            sec.get(t.symbol)?.name ?? "",
            t.quantity,
            t.priceUsd,
            t.feeUsd,
            t.usdThb,
          ]),
      ],
      [11, 6, 8, 28, 13, 12, 10, 9],
      { 4: "0.0000000", 5: USD, 6: USD, 7: "0.0000" },
    ),
    "Transactions",
  );

  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}
