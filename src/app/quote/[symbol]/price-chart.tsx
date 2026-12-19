"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmt, fmtPct, fmtSigned, tone } from "@/lib/format";
import { type PricePoint, RANGES, type Range } from "@/lib/prices/twelvedata";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** Axis labels from the string parts, so no timezone can shift them. */
function tick(t: string, range: Range): string {
  const [, m, d] = t.slice(0, 10).split("-");
  const date = `${Number(d)} ${MONTHS[Number(m) - 1]}`;
  if (range === "1D") return t.slice(11, 16);
  if (range === "5D" || range === "1M") return date;
  return `${MONTHS[Number(m) - 1]} ${t.slice(2, 4)}`;
}

interface Loaded {
  key: string;
  points?: PricePoint[];
  error?: string;
}

/** Price history with Google-Finance-style range buttons; data via /api/chart. */
export function PriceChart({
  symbol,
  today,
}: {
  symbol: string;
  /** The header's Finnhub quote, so the 1D change matches "today" exactly. */
  today: { price: number; prevClose: number };
}) {
  const [range, setRange] = useState<Range>("1M");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${symbol}:${range}`;

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}`, {
      signal: ctrl.signal,
    })
      .then((r) => r.json() as Promise<Omit<Loaded, "key">>)
      .then((body) => setLoaded({ key: `${symbol}:${range}`, ...body }))
      .catch(() => {
        if (!ctrl.signal.aborted)
          setLoaded({
            key: `${symbol}:${range}`,
            error: "Chart data unavailable",
          });
      });
    return () => ctrl.abort();
  }, [symbol, range]);

  // A response for an older range still in state counts as loading.
  const current = loaded?.key === key ? loaded : null;
  const points = current?.points ?? [];
  // 1D measures from yesterday's close like the header (and Google Finance),
  // not from the first intraday bar; other ranges use the series' own ends.
  const first =
    range === "1D" && points.length ? today.prevClose : points[0]?.close;
  const last =
    range === "1D" && points.length ? today.price : points.at(-1)?.close;
  const change = first && last ? last - first : null;
  const color = change !== null && change < 0 ? "var(--loss)" : "var(--gain)";

  return (
    <section className="border-border flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="group" aria-label="Chart range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => setRange(r)}
              className="text-muted hover:bg-card aria-pressed:bg-card aria-pressed:text-foreground rounded-md px-2.5 py-1 text-sm font-medium"
            >
              {r}
            </button>
          ))}
        </div>
        {change !== null && first && (
          <p className={`text-sm tabular-nums ${tone(change)}`}>
            {fmtSigned(change, 2)} ({fmtPct(change / first)}) {range}
          </p>
        )}
      </div>

      <div
        className="h-64"
        role="img"
        aria-label={
          change !== null && first
            ? `${symbol} price over ${range}: from $${fmt(first, 2)} to $${fmt(last!, 2)}.`
            : `${symbol} price chart`
        }
      >
        {!current ? (
          <p className="text-muted grid h-full place-items-center text-sm">
            Loading chart…
          </p>
        ) : current.error || points.length === 0 ? (
          <p className="text-muted grid h-full place-items-center text-sm">
            {current.error ?? "No price history for this range."}
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={points}
              margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="t"
                tickFormatter={(t: string) => tick(t, range)}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                minTickGap={32}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={(v: number) => fmt(v, v < 10 ? 2 : 0)}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={48}
              />
              <Tooltip
                labelFormatter={(t) =>
                  // Twelve Data times are the exchange's local time (New York).
                  String(t).length > 10
                    ? `${String(t).slice(0, 16)} ET`
                    : String(t)
                }
                formatter={(v) => [`$${fmt(Number(v), 2)}`, "Close"]}
                contentStyle={{
                  background: "var(--background)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Line
                dataKey="close"
                stroke={color}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className="text-muted text-xs">
        Data: Twelve Data. Intraday times are New York time.
      </p>
    </section>
  );
}
