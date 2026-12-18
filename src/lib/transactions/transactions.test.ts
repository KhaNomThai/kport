import { describe, expect, it } from "vitest";
import type { Transaction } from "@/types/portfolio";
import { checkLedgerChange, sharesHeld } from "./ledger";
import { SecurityInput, TransactionInput, formToObject } from "./schema";

const tx = (
  p: Partial<Transaction> & Pick<Transaction, "id">,
): Transaction => ({
  date: "2025-01-10",
  type: "BUY",
  symbol: "VOO",
  quantity: 10,
  priceUsd: 500,
  feeUsd: 0,
  usdThb: 34,
  ...p,
});

describe("TransactionInput", () => {
  const valid = {
    date: "2025-03-01",
    type: "BUY",
    symbol: " voo ",
    quantity: "0.1234567",
    priceUsd: "512.30",
    usdThb: "34.1",
  };

  it("coerces strings, uppercases symbol, defaults fee to 0", () => {
    expect(TransactionInput.parse(valid)).toEqual({
      date: "2025-03-01",
      type: "BUY",
      symbol: "VOO",
      quantity: 0.1234567,
      priceUsd: 512.3,
      feeUsd: 0,
      usdThb: 34.1,
    });
  });

  it.each([
    ["quantity", "0"],
    ["quantity", "-1"],
    ["priceUsd", "abc"],
    ["usdThb", "0"],
    ["feeUsd", "-0.5"],
    ["date", "01/03/2025"],
    ["type", "HOLD"],
    ["symbol", "BRK B"],
    ["symbol", "-1+2"], // a leading '-' would run as a formula in Excel
    ["quantity", "1e10"],
    ["quantity", "0.00000000001"], // rounds to 0 at numeric(20,10)
    ["priceUsd", "Infinity"],
    ["usdThb", "3400"],
  ])("rejects %s = %s", (field, value) => {
    expect(
      TransactionInput.safeParse({ ...valid, [field]: value }).success,
    ).toBe(false);
  });

  it("rounds to the decimals the database keeps", () => {
    const t = TransactionInput.parse({
      ...valid,
      quantity: "0.123456789012",
      priceUsd: "1.23456789",
      feeUsd: "0.1234567",
      usdThb: "34.12345678",
    });
    expect(t).toMatchObject({
      quantity: 0.123456789,
      priceUsd: 1.234568,
      feeUsd: 0.123457,
      usdThb: 34.123457,
    });
  });

  it("formToObject drops empty fields so defaults apply", () => {
    const f = new FormData();
    f.set("feeUsd", "");
    f.set("symbol", "QQQ");
    expect(formToObject(f)).toEqual({ symbol: "QQQ" });
  });

  it("SecurityInput fills Unknown sector", () => {
    expect(SecurityInput.parse({ assetType: "ETF" })).toEqual({
      name: "",
      assetType: "ETF",
      sector: "Unknown",
      exchange: "",
    });
  });
});

describe("checkLedgerChange", () => {
  const ledger = [
    tx({ id: "b1", date: "2025-01-10", quantity: 10 }),
    tx({ id: "s1", date: "2025-02-10", type: "SELL", quantity: 8 }),
  ];

  it("accepts a valid new SELL", () => {
    const sell = tx({
      id: "new",
      date: "2025-03-01",
      type: "SELL",
      quantity: 2,
    });
    expect(checkLedgerChange(ledger, { kind: "upsert", tx: sell })).toBeNull();
  });

  it("rejects an oversell on the new row itself", () => {
    const sell = tx({
      id: "new",
      date: "2025-03-01",
      type: "SELL",
      quantity: 3,
    });
    expect(checkLedgerChange(ledger, { kind: "upsert", tx: sell })).toMatch(
      /exceeds/,
    );
  });

  it("rejects editing an old BUY that breaks a later SELL", () => {
    const edited = { ...ledger[0]!, quantity: 5 };
    expect(checkLedgerChange(ledger, { kind: "upsert", tx: edited })).toMatch(
      /break the SELL of VOO on 2025-02-10/,
    );
  });

  it("rejects deleting a BUY that a later SELL depends on", () => {
    expect(checkLedgerChange(ledger, { kind: "delete", id: "b1" })).toMatch(
      /break the SELL/,
    );
  });

  it("allows deleting the SELL", () => {
    expect(checkLedgerChange(ledger, { kind: "delete", id: "s1" })).toBeNull();
  });

  it("keeps an already-broken ledger editable, but not the broken row", () => {
    // s1 oversells (left by two tabs saving at once): nothing else is blocked.
    const broken = [
      tx({ id: "b1", date: "2025-01-10", quantity: 1 }),
      tx({ id: "s1", date: "2025-02-10", type: "SELL", quantity: 8 }),
    ];
    const other = tx({ id: "new", symbol: "QQQ", date: "2025-03-01" });
    expect(checkLedgerChange(broken, { kind: "upsert", tx: other })).toBeNull();
    expect(checkLedgerChange(broken, { kind: "delete", id: "s1" })).toBeNull();
    const fixed = { ...broken[1]!, quantity: 1 };
    expect(checkLedgerChange(broken, { kind: "upsert", tx: fixed })).toBeNull();
    const stillBad = { ...broken[1]!, quantity: 5 };
    expect(checkLedgerChange(broken, { kind: "upsert", tx: stillBad })).toMatch(
      /exceeds/,
    );
    // A new oversell is still caught while the old one is there.
    const sell = tx({
      id: "new",
      date: "2025-03-01",
      type: "SELL",
      quantity: 2,
    });
    expect(checkLedgerChange(broken, { kind: "upsert", tx: sell })).toMatch(
      /exceeds/,
    );
  });

  it("same-day BUY then SELL is valid whatever the ids are", () => {
    const sameDay = [
      tx({ id: "zzz", date: "2025-04-01", quantity: 1 }),
      tx({ id: "aaa", date: "2025-04-01", type: "SELL", quantity: 1 }),
    ];
    expect(
      checkLedgerChange([], { kind: "upsert", tx: sameDay[0]! }),
    ).toBeNull();
    expect(
      checkLedgerChange([sameDay[0]!], { kind: "upsert", tx: sameDay[1]! }),
    ).toBeNull();
  });
});

describe("sharesHeld", () => {
  const ledger = [
    tx({ id: "b1", date: "2025-01-10", quantity: 10 }),
    tx({ id: "s1", date: "2025-02-10", type: "SELL", quantity: 8 }),
  ];
  it("counts trades up to the date", () => {
    expect(sharesHeld(ledger, "VOO", "2025-01-31")).toBe(10);
    expect(sharesHeld(ledger, "VOO", "2025-02-10")).toBe(2);
    expect(sharesHeld(ledger, "QQQ", "2025-02-10")).toBe(0);
  });
  it("ignores the row being edited", () => {
    expect(sharesHeld(ledger, "VOO", "2025-03-01", "s1")).toBe(10);
  });
});
