/**
 * Twelve Data price history for the quote page chart (Finnhub's candles are
 * paid-only). Free plan: 8 credits/min, 800/day, 1 credit per time_series
 * call. The key goes in a header so it stays out of URLs and logs.
 */

export const RANGES = ["1D", "5D", "1M", "6M", "YTD", "1Y", "5Y"] as const;
export type Range = (typeof RANGES)[number];

export interface PricePoint {
  /** Exchange local time: "YYYY-MM-DD" (daily) or "YYYY-MM-DD HH:mm:ss" (intraday). */
  t: string;
  close: number;
}

/** Which series a range is cut from: every daily range shares one 5-year series. */
export const SERIES = {
  "1D": { interval: "5min", outputsize: 100 }, // 78 bars in a 6.5-hour session
  "5D": { interval: "30min", outputsize: 80 }, // 13 bars a day × 5 days
  daily: { interval: "1day", outputsize: 1300 }, // ~252 trading days × 5 years
} as const;
export type SeriesKey = keyof typeof SERIES;

export const seriesFor = (range: Range): SeriesKey =>
  range === "1D" || range === "5D" ? range : "daily";

/** 8 calls/min is easy to hit on the free plan; callers show "try again" instead of failing. */
export class ChartRateLimitError extends Error {
  constructor() {
    super("Twelve Data rate limit reached; try again in a minute.");
  }
}

type Json = Record<string, unknown>;

/** GET /time_series → oldest-first points. Errors arrive as { status: "error", code, message }. */
export function parseTimeSeries(body: unknown): PricePoint[] {
  const b = (body ?? {}) as Json;
  if (b.status === "error") {
    if (b.code === 429) throw new ChartRateLimitError();
    throw new Error(`Twelve Data ${String(b.code)}: ${String(b.message)}`);
  }
  if (!Array.isArray(b.values)) return [];
  return (
    b.values
      // Prices come as strings ("148.85001").
      .map((v: Json) => ({ t: String(v.datetime), close: Number(v.close) }))
      .filter((p) => p.t && p.close > 0)
      // Sort here rather than trusting `order`: the slicing below needs oldest first.
      .sort((a, b) => a.t.localeCompare(b.t))
  );
}

export async function getTimeSeries(
  symbol: string,
  series: SeriesKey,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<PricePoint[]> {
  const { interval, outputsize } = SERIES[series];
  const res = await fetchFn(
    `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=${outputsize}`,
    {
      headers: { Authorization: `apikey ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    },
  );
  if (res.status === 429) throw new ChartRateLimitError();
  // Error bodies are JSON too (sometimes with HTTP 200), so parse before checking ok.
  const body = await res.json().catch(() => null);
  if (!body && !res.ok) throw new Error(`Twelve Data HTTP ${res.status}`);
  return parseTimeSeries(body);
}

/** "YYYY-MM-DD" minus whole months/years, as plain date maths (no timezone). */
function minus(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

/**
 * The part of a series a range shows, counted back from its LAST point (the
 * latest trading day), not from today: weekends and holidays then still show
 * a full day/week.
 */
export function sliceRange(points: PricePoint[], range: Range): PricePoint[] {
  const last = points.at(-1);
  if (!last) return [];
  const lastDay = last.t.slice(0, 10);
  const day = (p: PricePoint) => p.t.slice(0, 10);

  if (range === "1D") return points.filter((p) => day(p) === lastDay);
  if (range === "5D") {
    const days = [...new Set(points.map(day))].slice(-5);
    return points.filter((p) => day(p) >= days[0]!);
  }
  const start = {
    "1M": minus(lastDay, 1),
    "6M": minus(lastDay, 6),
    YTD: `${lastDay.slice(0, 4)}-01-01`,
    "1Y": minus(lastDay, 12),
    "5Y": minus(lastDay, 60),
  }[range];
  // Start from the last close BEFORE the range, so the range's change is
  // measured from it (how YTD is usually quoted) and early January isn't one point.
  const from = points.findLastIndex((p) => day(p) < start);
  return points.slice(Math.max(from, 0));
}
