import { describe, expect, it, vi } from "vitest";
import { MAX_AGE_MS, isFresh, staleSymbols } from "./cache";
import { RateLimitError, getQuote } from "./finnhub";
import { getUsdThb } from "./fx";
import { resolveQuotes } from "./resolve";

/** A fetch stub that answers every call with `body` and `status`. */
const fakeFetch = (body: unknown, status = 200) =>
  vi.fn(
    async () => new Response(JSON.stringify(body), { status }),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

describe("getQuote (Finnhub)", () => {
  it("maps c/pc and sends the key as a header, not in the URL", async () => {
    const f = fakeFetch({
      c: 190.5,
      d: 1,
      dp: 0.5,
      h: 0,
      l: 0,
      o: 0,
      pc: 189.5,
      t: 1,
    });
    expect(await getQuote("BRK.B", "secret", f)).toEqual({
      price: 190.5,
      prevClose: 189.5,
      // Zero h/l/o (no trades yet today) fall back to the current price.
      high: 190.5,
      low: 190.5,
      open: 190.5,
      time: 1,
    });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://finnhub.io/api/v1/quote?symbol=BRK.B");
    expect(url).not.toContain("secret");
    expect(init.headers).toEqual({ "X-Finnhub-Token": "secret" });
  });

  it("treats an all-zero answer as unknown symbol", async () => {
    await expect(
      getQuote("NOPE", "k", fakeFetch({ c: 0, pc: 0, t: 0 })),
    ).rejects.toThrow(/No quote for NOPE/);
  });

  it("falls back to price when prev close is missing", async () => {
    expect(await getQuote("X", "k", fakeFetch({ c: 10 }))).toMatchObject({
      price: 10,
      prevClose: 10,
    });
  });

  it("throws RateLimitError on 429 and a plain error on other HTTP errors", async () => {
    await expect(getQuote("X", "k", fakeFetch({}, 429))).rejects.toBeInstanceOf(
      RateLimitError,
    );
    await expect(
      getQuote("X", "k", fakeFetch({ error: "Invalid API key." }, 401)),
    ).rejects.toThrow(/HTTP 401/);
  });
});

describe("getUsdThb (Frankfurter v2)", () => {
  it("reads the THB row", async () => {
    const f = fakeFetch([
      { date: "2026-12-18", base: "USD", quote: "THB", rate: 34.058 },
    ]);
    expect(await getUsdThb(f)).toBe(34.058);
    expect(f.mock.calls[0]?.[0]).toBe(
      "https://api.frankfurter.dev/v2/rates?base=USD&quotes=THB",
    );
  });

  it("rejects an unexpected shape or HTTP error", async () => {
    await expect(getUsdThb(fakeFetch({ rates: { THB: 34 } }))).rejects.toThrow(
      /no USD\/THB/,
    );
    await expect(getUsdThb(fakeFetch({ status: 422 }, 422))).rejects.toThrow(
      /HTTP 422/,
    );
  });
});

describe("cache age", () => {
  const now = Date.parse("2026-12-18T10:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("isFresh is true only inside the 15-minute window", () => {
    expect(isFresh(ago(MAX_AGE_MS - 1000), now)).toBe(true);
    expect(isFresh(ago(MAX_AGE_MS), now)).toBe(false);
    expect(isFresh(undefined, now)).toBe(false);
  });

  it("staleSymbols skips fresh ones and de-duplicates", () => {
    const cached = [
      { symbol: "AAPL", fetched_at: ago(60_000) },
      { symbol: "MSFT", fetched_at: ago(MAX_AGE_MS + 1) },
    ];
    expect(staleSymbols(["AAPL", "MSFT", "NVDA", "NVDA"], cached, now)).toEqual(
      ["NVDA", "MSFT"],
    );
  });

  it("staleSymbols puts never-fetched, then the oldest, first", () => {
    // Runs refresh only the first 50: the daily cron must not redo the same ones.
    const cached = [
      { symbol: "A", fetched_at: ago(MAX_AGE_MS * 2) },
      { symbol: "B", fetched_at: ago(MAX_AGE_MS * 9) },
      { symbol: "C", fetched_at: ago(MAX_AGE_MS * 5) },
    ];
    expect(staleSymbols(["A", "B", "C", "D"], cached, now)).toEqual([
      "D",
      "B",
      "C",
      "A",
    ]);
  });
});

describe("resolveQuotes", () => {
  it("manual beats market; none when neither", () => {
    const { quotes, source } = resolveQuotes(
      ["A", "B", "C"],
      [{ symbol: "A", price: 5, prevClose: null, updatedAt: "t1" }],
      [
        { symbol: "A", price: 9, prevClose: 9, fetchedAt: "t0" },
        { symbol: "B", price: 2, prevClose: 1.5, fetchedAt: "t0" },
      ],
    );
    expect(source).toEqual({ A: "manual", B: "market", C: "none" });
    expect(quotes).toEqual([
      { symbol: "A", price: 5, prevClose: 5, fetchedAt: "t1" },
      { symbol: "B", price: 2, prevClose: 1.5, fetchedAt: "t0" },
    ]);
  });
});
