/**
 * Golden test: replays my real Google Sheet ledger and compares with the sheet's numbers.
 *
 * The fixture holds real trades, so it is gitignored and this suite SKIPS when the
 * file is absent (e.g. in CI). Recreate it locally from docs/KPort-Claude-Code-Prompts.md.
 *
 * Expected values below are computed from UNROUNDED amounts (quantity × price).
 * The sheet itself rounds each "Amount (USD)" to 2 dp before multiplying by FX,
 * so its displayed THB costs can differ from ours by a few satang — that's the
 * sheet's rounding, not an engine bug.
 */
import { existsSync, readFileSync } from "node:fs";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { computeHoldings, computePositions, computeSummary } from "@/lib/calc";
import type { Quote, Security, Transaction } from "@/types/portfolio";

const FIXTURE = new URL("./fixtures/sheet-transactions.csv", import.meta.url);

interface Row {
  date: string;
  type: string;
  symbol: string;
  exchange: string;
  name: string;
  quantity: string;
  price_usd: string;
  usd_thb: string;
}

function load(): { transactions: Transaction[]; securities: Security[] } {
  const { data } = Papa.parse<Row>(readFileSync(FIXTURE, "utf8"), {
    header: true,
    skipEmptyLines: true,
  });
  const etfs = new Set(["QQQM", "IVV", "SMH"]);
  const securities = new Map<string, Security>();
  const transactions = data.map((r, i): Transaction => {
    securities.set(r.symbol, {
      symbol: r.symbol,
      name: r.name,
      assetType: etfs.has(r.symbol) ? "ETF" : "Stock",
      sector: "Unknown",
      exchange: r.exchange,
    });
    return {
      id: String(i).padStart(4, "0"),
      date: r.date,
      type: r.type as Transaction["type"],
      symbol: r.symbol,
      quantity: Number(r.quantity),
      priceUsd: Number(r.price_usd),
      feeUsd: 0,
      usdThb: Number(r.usd_thb),
    };
  });
  return { transactions, securities: [...securities.values()] };
}

// symbol: [shares, costUsd, costThb]
const EXPECTED: Record<string, [number, number, number]> = {
  AAPL: [0.1146447, 30.67, 992.63],
  AMD: [0.3019314, 123.4, 3977.16],
  AMZN: [0.4254187, 94.06, 3001.72],
  GOOGL: [0.5209987, 159.05, 5092.78],
  IVV: [0.0916943, 62.09, 1974.24],
  META: [0.2492728, 155.54, 5000.19],
  MSFT: [0.3414064, 157.37, 4980.28],
  NET: [0.4718401, 92.76, 2991.48],
  NVDA: [1.5918114, 280.51, 8995.72],
  PLTR: [0.8062281, 124.51, 3995.28],
  QQQM: [0.7314185, 188.87, 6016.33],
  SMH: [0.2429232, 96.15, 3017.64],
  SNDK: [1.901288, 272.91, 8970.73],
};

// Prices on 2026-12-18: [price, prevClose]
const PRICES: Record<string, [number, number]> = {
  AAPL: [328.73, 326.57],
  AMD: [507.18, 454.45],
  AMZN: [259.43, 250.29],
  GOOGL: [279.92, 266.0],
  IVV: [719.29, 696.48],
  META: [703.8, 677.91],
  MSFT: [439.2, 422.29],
  NET: [366.05, 366.1],
  NVDA: [137.77, 123.28],
  PLTR: [194.8, 182.96],
  QQQM: [274.84, 263.01],
  SMH: [468.28, 432.29],
  SNDK: [96.55, 92.01],
};

const within = (actual: number, expected: number, tol: number) =>
  expect(
    Math.abs(actual - expected),
    `${actual} vs ${expected}`,
  ).toBeLessThanOrEqual(tol);

describe.skipIf(!existsSync(FIXTURE))("golden: Google Sheet ledger", () => {
  const { transactions, securities } = existsSync(FIXTURE)
    ? load()
    : { transactions: [], securities: [] };

  it("has 33 transactions and 13 holdings", () => {
    expect(transactions).toHaveLength(33);
    expect(computePositions(transactions).positions).toHaveLength(13);
  });

  it("matches per-symbol shares and cost", () => {
    const { positions } = computePositions(transactions);
    for (const p of positions) {
      const exp = EXPECTED[p.symbol];
      expect(exp, p.symbol).toBeDefined();
      if (!exp) continue;
      const [shares, costUsd, costThb] = exp;
      expect(p.shares.toFixed(7), p.symbol).toBe(shares.toFixed(7));
      within(p.costUsd, costUsd, 0.01);
      within(p.costThb, costThb, 0.05);
    }
    within(
      positions.reduce((s, p) => s + p.costUsd, 0),
      1837.89,
      0.1,
    );
    within(
      positions.reduce((s, p) => s + p.costThb, 0),
      59006.16,
      0.1,
    );
  });

  it("matches the dashboard summary at 2026-12-18 prices, fx 34.17", () => {
    const fxNow = 34.17;
    const quotes: Quote[] = Object.entries(PRICES).map(
      ([symbol, [price, prevClose]]) => ({
        symbol,
        price,
        prevClose,
        fetchedAt: "2026-12-18T21:00:00Z",
      }),
    );
    const { positions } = computePositions(transactions);
    const holdings = computeHoldings(positions, quotes, securities, fxNow);
    const s = computeSummary(holdings, positions, fxNow);

    within(s.valueUsd, 1885.79, 0.01);
    within(s.valueThb, 64437.32, 1);
    within(s.unrealizedThb, 5431.16, 1);
    within(s.gainFromPriceThb, 1636.75, 1);
    within(s.gainFromFxThb, 3794.4, 1);
    within(s.todayThb, 3425.28, 1);
    within(s.returnThbPct * 100, 9.2, 0.05);
    within(s.returnUsdPct * 100, 2.61, 0.05);

    const largest = [...holdings].sort((a, b) => b.weight - a.weight)[0];
    expect(largest?.symbol).toBe("NVDA");
    within((largest?.weight ?? 0) * 100, 11.63, 0.05);
  });
});
