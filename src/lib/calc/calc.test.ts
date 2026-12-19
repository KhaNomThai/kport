import { describe, expect, it } from "vitest";
import type { Quote, Security, Transaction } from "@/types/portfolio";
import {
  combineSummaries,
  computeHoldings,
  computePositions,
  computeSummary,
  heldSymbols,
  monthlyInvested,
  validateTransactions,
} from "@/lib/calc";

// Small factory so each test only spells out what matters.
let seq = 0;
function tx(
  type: "BUY" | "SELL",
  quantity: number,
  priceUsd: number,
  usdThb: number,
  extra: Partial<Transaction> = {},
): Transaction {
  seq += 1;
  return {
    id: `t${String(seq).padStart(3, "0")}`,
    date: "2026-01-01",
    type,
    symbol: "AAA",
    quantity,
    priceUsd,
    feeUsd: 0,
    usdThb,
    ...extra,
  };
}

function only<T>(items: T[]): T {
  expect(items).toHaveLength(1);
  return items[0] as T;
}

describe("computePositions — average cost", () => {
  it("averages two buys at different prices and FX", () => {
    const { positions } = computePositions([
      tx("BUY", 10, 100, 32, { date: "2026-01-01" }),
      tx("BUY", 10, 120, 34, { date: "2026-01-02" }),
    ]);
    const p = only(positions);
    // cost USD = 10×100 + 10×120 = 2,200
    // cost THB = 1,000×32 + 1,200×34 = 32,000 + 40,800 = 72,800
    expect(p.shares).toBe(20);
    expect(p.costUsd).toBe(2200);
    expect(p.costThb).toBe(72800);
    expect(p.buyCount).toBe(2);
  });

  it("partial sell: plan example (buy 10@100 fx32, buy 10@120 fx34, sell 5@150 fx35)", () => {
    const sell = tx("SELL", 5, 150, 35, { date: "2026-01-03" });
    const { positions, realizedBySell } = computePositions([
      tx("BUY", 10, 100, 32, { date: "2026-01-01" }),
      tx("BUY", 10, 120, 34, { date: "2026-01-02" }),
      sell,
    ]);
    const p = only(positions);
    // f = 5/20 = 25% → removed cost $550 / ฿18,200
    // proceeds $750, at fx 35 = ฿26,250
    // realized USD = 750 − 550 = 200; realized THB = 26,250 − 18,200 = 8,050
    // remaining: 15 shares, $1,650 / ฿54,600
    expect(p.shares).toBe(15);
    expect(p.costUsd).toBe(1650);
    expect(p.costThb).toBe(54600);
    expect(p.realizedUsd).toBe(200);
    expect(p.realizedThb).toBe(8050);
    expect(p.sellCount).toBe(1);
    expect(realizedBySell[sell.id]).toEqual({ usd: 200, thb: 8050 });
  });

  it("selling everything closes the position with exactly zero cost", () => {
    const { positions } = computePositions([
      tx("BUY", 0.1234567, 100, 32, { date: "2026-01-01" }),
      tx("SELL", 0.1234567, 110, 33, { date: "2026-02-01" }),
    ]);
    const p = only(positions);
    // cost $12.34567 / ฿395.06144; proceeds $13.580237 → ×33 = ฿448.147821
    expect(p.shares).toBe(0);
    expect(p.costUsd).toBe(0);
    expect(p.costThb).toBe(0);
    expect(p.realizedUsd).toBeCloseTo(1.234567, 9);
    expect(p.realizedThb).toBeCloseTo(448.147821 - 395.06144, 9);
  });

  it("includes fees: added to cost on BUY, subtracted from proceeds on SELL", () => {
    const { positions } = computePositions([
      tx("BUY", 10, 100, 30, { feeUsd: 2, date: "2026-01-01" }),
      tx("SELL", 5, 120, 31, { feeUsd: 1, date: "2026-01-02" }),
    ]);
    const p = only(positions);
    // BUY: cost $1,002, ฿30,060
    // SELL half: removed $501 / ฿15,030; net proceeds $599 → ฿18,569
    // realized $98 / ฿3,539; remaining $501 / ฿15,030
    expect(p.costUsd).toBe(501);
    expect(p.costThb).toBe(15030);
    expect(p.realizedUsd).toBe(98);
    expect(p.realizedThb).toBe(3539);
  });

  it("replays in date order (then id), regardless of input order", () => {
    const buy = tx("BUY", 10, 100, 32, { date: "2026-01-01" });
    const sell = tx("SELL", 10, 150, 32, { date: "2026-03-01" });
    // Sell listed first in the input: would be an oversell if not sorted.
    const { positions } = computePositions([sell, buy]);
    expect(only(positions).realizedUsd).toBe(500);
  });

  it("same day: replays in entry order (seq), so sell-then-buy-back is right", () => {
    // Hold 10 @ $100, then on one day sell 10 @ $120 and buy 10 back @ $120.
    const day = { date: "2026-02-01" };
    const sell = tx("SELL", 10, 120, 30, { ...day, seq: 2 });
    const { positions, realizedBySell } = computePositions([
      tx("BUY", 10, 120, 30, { ...day, seq: 3 }), // listed first on purpose
      tx("BUY", 10, 100, 30, { date: "2026-01-01", seq: 1 }),
      sell,
    ]);
    const p = only(positions);
    // Sell first: realized 10 × (120 − 100) = $200; new cost basis $1,200.
    // (BUY-first would give realized $100 and avg cost $110.)
    expect(realizedBySell[sell.id]?.usd).toBe(200);
    expect(p.shares).toBe(10);
    expect(p.costUsd).toBe(1200);
  });

  it("same day without seq (not saved yet): BUYs first, after saved rows", () => {
    const day = { date: "2026-02-01" };
    const errors = validateTransactions([
      tx("SELL", 1, 10, 30, { ...day }), // unsaved: no seq
      tx("BUY", 1, 10, 30, { ...day }),
    ]);
    expect(errors).toEqual([]);
    // A saved same-day SELL that needs the unsaved BUY is an oversell.
    const saved = tx("SELL", 1, 10, 30, { ...day, seq: 5 });
    expect(
      validateTransactions([saved, tx("BUY", 1, 10, 30, { ...day })]),
    ).toHaveLength(1);
  });

  it("keeps symbols separate and sorted", () => {
    const { positions } = computePositions([
      tx("BUY", 1, 10, 30, { symbol: "ZZZ" }),
      tx("BUY", 2, 10, 30, { symbol: "AAA" }),
    ]);
    expect(positions.map((p) => p.symbol)).toEqual(["AAA", "ZZZ"]);
  });

  it("throws on an oversell (callers should validate first)", () => {
    expect(() =>
      computePositions([
        tx("BUY", 1, 10, 30),
        tx("SELL", 2, 10, 30, { date: "2026-01-02" }),
      ]),
    ).toThrow(/exceeds/);
  });
});

describe("validateTransactions", () => {
  it("accepts a valid ledger", () => {
    expect(
      validateTransactions([
        tx("BUY", 1, 10, 30),
        tx("SELL", 1, 10, 30, { date: "2026-01-02" }),
      ]),
    ).toEqual([]);
  });

  it("flags selling more than held at that point in time", () => {
    const sell = tx("SELL", 5, 10, 30, { date: "2026-01-02" });
    const errors = validateTransactions([
      tx("BUY", 3, 10, 30, { date: "2026-01-01" }),
      sell,
      // A later buy does not make the earlier sell valid.
      tx("BUY", 10, 10, 30, { date: "2026-01-03" }),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.transactionId).toBe(sell.id);
    expect(errors[0]?.message).toMatch(/exceeds/i);
  });

  it("flags non-positive quantity, price, fx, negative fee, bad date and empty symbol", () => {
    const bad = [
      tx("BUY", 0, 10, 30),
      tx("BUY", 1, -1, 30),
      tx("BUY", 1, 10, 0),
      tx("BUY", 1, 10, 30, { feeUsd: -1 }),
      tx("BUY", 1, 10, 30, { date: "2026-13-40" }),
      tx("BUY", 1, 10, 30, { symbol: " " }),
      tx("BUY", Number.NaN, 10, 30),
    ];
    const errors = validateTransactions(bad);
    expect(new Set(errors.map((e) => e.transactionId))).toEqual(
      new Set(bad.map((t) => t.id)),
    );
  });
});

const securities: Security[] = [
  {
    symbol: "AAA",
    name: "Aaa Corp",
    assetType: "Stock",
    sector: "Tech",
    exchange: "NASDAQ",
  },
  {
    symbol: "EEE",
    name: "Eee ETF",
    assetType: "ETF",
    sector: "Broad",
    exchange: "NYSEARCA",
  },
];
const q = (symbol: string, price: number, prevClose: number): Quote => ({
  symbol,
  price,
  prevClose,
  fetchedAt: "2026-12-18T00:00:00Z",
});

describe("computeHoldings", () => {
  it("values holdings, weights them, and skips closed positions", () => {
    const { positions } = computePositions([
      tx("BUY", 10, 100, 32), // AAA: $1,000 / ฿32,000
      tx("BUY", 5, 200, 30, { symbol: "EEE" }), // EEE: $1,000 / ฿30,000
      tx("BUY", 1, 50, 30, { symbol: "CLOSED" }),
      tx("SELL", 1, 60, 30, { symbol: "CLOSED", date: "2026-02-01" }),
    ]);
    const holdings = computeHoldings(
      positions,
      [q("AAA", 110, 100), q("EEE", 180, 190)],
      securities,
      35,
    );
    expect(holdings.map((h) => h.symbol)).toEqual(["AAA", "EEE"]);
    const [a, e] = holdings as [(typeof holdings)[0], (typeof holdings)[0]];

    // AAA: value $1,100 → ฿38,500; gain ฿6,500 on ฿32,000
    expect(a.avgCostUsd).toBe(100);
    expect(a.avgCostThb).toBe(3200);
    expect(a.valueThb).toBe(38500);
    expect(a.unrealizedThb).toBe(6500);
    expect(a.unrealizedUsd).toBe(100);
    expect(a.returnThbPct).toBeCloseTo(6500 / 32000, 12);
    expect(a.returnUsdPct).toBeCloseTo(0.1, 12);
    expect(a.todayThb).toBe(10 * 10 * 35);
    expect(a.todayPct).toBeCloseTo(0.1, 12);
    // EEE: value $900 → ฿31,500. Total ฿70,000
    expect(e.valueThb).toBe(31500);
    expect(a.weight).toBeCloseTo(38500 / 70000, 12);
    expect(a.weight + e.weight).toBeCloseTo(1, 12);
    expect(e.assetType).toBe("ETF");
  });

  it("falls back to avg cost when a quote is missing, and to placeholders when security is unknown", () => {
    const { positions } = computePositions([
      tx("BUY", 2, 50, 30, { symbol: "NEW" }),
    ]);
    const h = only(computeHoldings(positions, [], [], 35));
    expect(h.hasQuote).toBe(false);
    expect(h.priceUsd).toBe(50);
    expect(h.unrealizedUsd).toBe(0);
    expect(h.todayThb).toBe(0);
    expect(h.name).toBe("NEW");
    expect(h.assetType).toBe("Unknown");
    expect(h.sector).toBe("Unknown");
    // Still exposed to FX: cost ฿3,000, value 100 × 35 = ฿3,500
    expect(h.unrealizedThb).toBe(500);
  });

  it("returns an empty list for no positions", () => {
    expect(computeHoldings([], [], [], 35)).toEqual([]);
  });
});

describe("computeSummary", () => {
  it("totals, splits unrealized into price + FX, and allocates", () => {
    const txs = [
      tx("BUY", 10, 100, 32),
      tx("BUY", 5, 200, 30, { symbol: "EEE" }),
      tx("SELL", 5, 120, 33, { date: "2026-02-01" }),
    ];
    const { positions } = computePositions(txs);
    const fxNow = 35;
    const holdings = computeHoldings(
      positions,
      [q("AAA", 110, 100), q("EEE", 180, 190)],
      securities,
      fxNow,
    );
    const s = computeSummary(holdings, positions, fxNow);

    // AAA left: 5 sh, $500 / ฿16,000, value $550. EEE: $1,000 / ฿30,000, value $900
    expect(s.holdingsCount).toBe(2);
    expect(s.costUsd).toBe(1500);
    expect(s.costThb).toBe(46000);
    expect(s.valueUsd).toBe(1450);
    expect(s.valueThb).toBe(50750);
    expect(s.unrealizedThb).toBe(4750);
    expect(s.gainFromPriceThb).toBe(-50 * 35); // stocks lost $50
    expect(s.gainFromFxThb).toBe(1500 * 35 - 46000); // baht weakened: +฿6,500
    expect(s.gainFromPriceThb + s.gainFromFxThb).toBe(s.unrealizedThb);
    // AAA sell: proceeds $600 ×33 = ฿19,800 − removed ฿16,000
    expect(s.realizedUsd).toBe(100);
    expect(s.realizedThb).toBe(3800);
    // Invested: AAA ฿32,000 + EEE ฿30,000; total gain = unrealized + realized
    expect(s.investedThb).toBe(62000);
    expect(s.totalGainThb).toBe(4750 + 3800);
    expect(s.totalGainPct).toBeCloseTo(8550 / 62000, 12);
    expect(s.avgBuyFx).toBeCloseTo(46000 / 1500, 12);
    // today: AAA +$50, EEE −$50 → 0
    expect(s.todayThb).toBe(0);
    expect(s.allocationBySector.map((x) => x.key)).toEqual(["Broad", "Tech"]);
    expect(s.allocationByAssetType.map((x) => x.key)).toEqual(["ETF", "Stock"]);
    expect(
      s.allocationBySector.reduce((sum, x) => sum + x.weight, 0),
    ).toBeCloseTo(1, 12);
  });

  it("property: price gain + FX gain === unrealized for many random portfolios", () => {
    // Deterministic pseudo-random generator so failures are reproducible.
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (let run = 0; run < 200; run++) {
      const txs: Transaction[] = [];
      for (let i = 0; i < 6; i++) {
        txs.push(
          tx(
            "BUY",
            +(rand() * 3).toFixed(7) + 0.0000001,
            +(rand() * 500 + 1).toFixed(2),
            30 + rand() * 5,
            {
              symbol: i % 2 ? "EEE" : "AAA",
              date: `2026-01-${String(i + 1).padStart(2, "0")}`,
            },
          ),
        );
      }
      const { positions } = computePositions(txs);
      const fxNow = 30 + rand() * 5;
      const holdings = computeHoldings(
        positions,
        [
          q("AAA", rand() * 500, rand() * 500),
          q("EEE", rand() * 500, rand() * 500),
        ],
        securities,
        fxNow,
      );
      const s = computeSummary(holdings, positions, fxNow);
      expect(s.gainFromPriceThb + s.gainFromFxThb).toBeCloseTo(
        s.unrealizedThb,
        6,
      );
    }
  });

  it("is all zeros for an empty portfolio (no division by zero)", () => {
    const s = computeSummary([], [], 35);
    expect(s.valueThb).toBe(0);
    expect(s.returnThbPct).toBe(0);
    expect(s.returnUsdPct).toBe(0);
    expect(s.avgBuyFx).toBe(0);
    expect(s.todayPct).toBe(0);
    expect(s.totalGainPct).toBe(0);
    expect(s.allocationBySector).toEqual([]);
  });

  it("total gain % stays over all money invested after a big sell", () => {
    // Buy 10 @100 fx30 (฿30,000), sell 9 @110 fx30: realized ฿29,700 − ฿27,000.
    const txs = [
      tx("BUY", 10, 100, 30),
      tx("SELL", 9, 110, 30, { date: "2026-02-01" }),
    ];
    const { positions } = computePositions(txs);
    const holdings = computeHoldings(
      positions,
      [q("AAA", 110, 110)],
      securities,
      30,
    );
    const s = computeSummary(holdings, positions, 30);
    expect(s.realizedThb).toBe(2700);
    expect(s.unrealizedThb).toBe(300); // 1 share left: ฿3,300 vs ฿3,000 cost
    expect(s.totalGainThb).toBe(3000);
    // ฿3,000 on ฿30,000 put in is 10%, not 100% of the ฿3,000 still held.
    expect(s.totalGainPct).toBeCloseTo(0.1, 12);
  });
});

describe("monthlyInvested", () => {
  it("sums BUYs in THB per month, zero-fills gaps up to endMonth, ignores SELLs", () => {
    const result = monthlyInvested(
      [
        tx("BUY", 1, 100, 30, { date: "2025-11-15" }), // ฿3,000
        tx("BUY", 1, 100, 32, { date: "2025-11-30", feeUsd: 1 }), // ฿3,232
        tx("SELL", 1, 100, 32, { date: "2025-12-02" }),
        tx("BUY", 2, 50, 31, { date: "2026-02-01" }), // ฿3,100
      ],
      "2026-03",
    );
    expect(result).toEqual([
      { month: "2025-11", amountThb: 6232 },
      { month: "2025-12", amountThb: 0 },
      { month: "2026-01", amountThb: 0 },
      { month: "2026-02", amountThb: 3100 },
      { month: "2026-03", amountThb: 0 },
    ]);
  });

  it("extends past endMonth if there are later buys, and is empty with no buys", () => {
    expect(
      monthlyInvested(
        [tx("BUY", 1, 10, 30, { date: "2026-02-10" })],
        "2026-01",
      ).map((m) => m.month),
    ).toEqual(["2026-02"]);
    expect(monthlyInvested([], "2026-01")).toEqual([]);
  });
});

describe("combineSummaries", () => {
  it("sums per-portfolio summaries and recomputes the ratios", () => {
    const summarize = (txs: Transaction[], quotes: Quote[]) => {
      const { positions } = computePositions(txs);
      return computeSummary(
        computeHoldings(positions, quotes, securities, 35),
        positions,
        35,
      );
    };
    // Same symbol in two portfolios at different costs: each keeps its own average.
    const a = summarize([tx("BUY", 10, 100, 32)], [q("AAA", 110, 100)]);
    const b = summarize([tx("BUY", 10, 50, 30)], [q("AAA", 110, 100)]);
    const t = combineSummaries([a, b]);

    expect(t.valueThb).toBe(a.valueThb + b.valueThb); // 2 × 10 × 110 × 35
    expect(t.costThb).toBe(32000 + 15000);
    expect(t.unrealizedThb).toBe(77000 - 47000);
    expect(t.returnThbPct).toBeCloseTo(30000 / 47000, 12);
    expect(t.todayThb).toBe(a.todayThb + b.todayThb);
  });

  it("is all zeros for no portfolios", () => {
    expect(combineSummaries([])).toMatchObject({
      valueThb: 0,
      returnThbPct: 0,
      todayPct: 0,
    });
  });
});

describe("heldSymbols", () => {
  it("lists symbols with shares left in any ledger, closed ones dropped", () => {
    const a = [
      tx("BUY", 0.1, 10, 34, { symbol: "VOO" }),
      tx("BUY", 0.2, 10, 34, { symbol: "VOO" }),
      tx("SELL", 0.3, 10, 34, { symbol: "VOO", date: "2026-02-01" }), // exactly 0 left
      tx("BUY", 1, 10, 34, { symbol: "QQQ" }),
    ];
    const b = [tx("BUY", 2, 10, 34, { symbol: "VOO" })];
    expect(heldSymbols([a])).toEqual(["QQQ"]);
    expect(heldSymbols([a, b])).toEqual(["QQQ", "VOO"]);
  });

  it("never throws on a ledger that oversells", () => {
    const broken = [
      tx("BUY", 1, 10, 34, { symbol: "VOO" }),
      tx("SELL", 5, 10, 34, { symbol: "VOO", date: "2026-02-01" }),
      tx("BUY", 1, 10, 34, { symbol: "NVDA" }),
    ];
    expect(heldSymbols([broken])).toEqual(["NVDA"]);
  });
});
