import { describe, expect, it, vi } from "vitest";
import {
  ChartRateLimitError,
  type PricePoint,
  getTimeSeries,
  parseTimeSeries,
  seriesFor,
  sliceRange,
} from "./twelvedata";

const fakeFetch = (body: unknown, status = 200) =>
  vi.fn(
    async () => new Response(JSON.stringify(body), { status }),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

// Shape from the Twelve Data docs: newest first, numbers as strings.
const OK = {
  meta: {
    symbol: "AAPL",
    interval: "1day",
    exchange_timezone: "America/New_York",
  },
  values: [
    {
      datetime: "2026-12-17",
      open: "1",
      high: "1",
      low: "1",
      close: "151.50000",
      volume: "9",
    },
    {
      datetime: "2026-12-16",
      open: "1",
      high: "1",
      low: "1",
      close: "150.25000",
      volume: "9",
    },
  ],
  status: "ok",
};

describe("parseTimeSeries", () => {
  it("turns string prices into numbers, oldest first", () => {
    expect(parseTimeSeries(OK)).toEqual([
      { t: "2026-12-16", close: 150.25 },
      { t: "2026-12-17", close: 151.5 },
    ]);
  });

  it("maps code 429 to ChartRateLimitError, other errors to Error", () => {
    expect(() =>
      parseTimeSeries({ status: "error", code: 429, message: "limit" }),
    ).toThrow(ChartRateLimitError);
    expect(() =>
      parseTimeSeries({ status: "error", code: 400, message: "bad symbol" }),
    ).toThrow(/400: bad symbol/);
  });
});

describe("getTimeSeries", () => {
  it("sends the key as a header and asks for the series' size", async () => {
    const f = fakeFetch(OK);
    await getTimeSeries("BRK.B", "daily", "secret", f);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://api.twelvedata.com/time_series?symbol=BRK.B&interval=1day&outputsize=1300",
    );
    expect(url).not.toContain("secret");
    expect(init.headers).toEqual({ Authorization: "apikey secret" });
  });

  it("throws ChartRateLimitError on HTTP 429", async () => {
    await expect(
      getTimeSeries("X", "1D", "k", fakeFetch({}, 429)),
    ).rejects.toBeInstanceOf(ChartRateLimitError);
  });
});

describe("sliceRange", () => {
  const p = (t: string, close = 1): PricePoint => ({ t, close });

  it("1D keeps only the last trading day, even on a weekend", () => {
    const pts = [
      p("2026-12-17 15:55:00"),
      p("2026-12-18 09:30:00"),
      p("2026-12-18 15:55:00"),
    ];
    expect(sliceRange(pts, "1D").map((x) => x.t)).toEqual([
      "2026-12-18 09:30:00",
      "2026-12-18 15:55:00",
    ]);
  });

  it("5D keeps the last 5 distinct trading days", () => {
    const days = ["10", "11", "14", "15", "16", "17", "18"].map((d) =>
      p(`2026-12-${d} 10:00:00`),
    );
    expect(sliceRange(days, "5D")[0]!.t).toBe("2026-12-14 10:00:00");
  });

  it("daily ranges start at the last close before the range (the baseline)", () => {
    const pts = [
      p("2025-12-30", 90),
      p("2025-12-31", 100),
      p("2026-01-02", 110),
    ];
    expect(sliceRange(pts, "YTD")).toEqual([
      p("2025-12-31", 100),
      p("2026-01-02", 110),
    ]);
    expect(
      sliceRange([p("2026-11-17"), p("2026-11-18"), p("2026-12-18")], "1M").map(
        (x) => x.t,
      ),
    ).toEqual(["2026-11-17", "2026-11-18", "2026-12-18"]);
  });

  it("keeps everything when history is shorter than the range", () => {
    const pts = [p("2026-06-01"), p("2026-12-18")];
    expect(sliceRange(pts, "5Y")).toEqual(pts);
    expect(sliceRange([], "1Y")).toEqual([]);
  });

  it("uses one daily series for every range from 1M up", () => {
    expect(
      ["1M", "6M", "YTD", "1Y", "5Y"].map((r) => seriesFor(r as never)),
    ).toEqual(Array(5).fill("daily"));
    expect(seriesFor("1D")).toBe("1D");
  });
});
