"use client";

import { useState } from "react";
import { fmt, fmtPct, fmtSigned, tone } from "@/app/transactions/format";
import type { PriceSource } from "@/lib/prices/resolve";
import type { Holding, PortfolioSummary } from "@/types/portfolio";
import {
  ManualPriceDialog,
  type PriceTarget,
  SOURCE_BADGE,
} from "./prices-panel";

type Key = Exclude<keyof Holding, "assetType" | "hasQuote">;

// [sort key, header]. Symbol sorts A→Z first; numbers sort big→small first.
const COLUMNS: [Key, string][] = [
  ["symbol", "Symbol"],
  ["shares", "Shares"],
  ["avgCostUsd", "Avg cost"],
  ["priceUsd", "Price"],
  ["todayPct", "Today"],
  ["costThb", "Cost ฿"],
  ["valueThb", "Value ฿"],
  ["unrealizedThb", "Gain ฿"],
  ["returnThbPct", "Gain %"],
  ["weight", "Weight"],
];

interface Props {
  holdings: Holding[];
  source: Record<string, PriceSource>;
  summary: PortfolioSummary;
}

export function HoldingsTable({ holdings, source, summary }: Props) {
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({
    key: "valueThb",
    desc: true,
  });
  const [editing, setEditing] = useState<PriceTarget | null>(null);

  const rows = [...holdings].sort((a, b) => {
    const x = a[sort.key];
    const y = b[sort.key];
    const c =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y));
    return sort.desc ? -c : c;
  });

  const onSort = (key: Key) =>
    setSort((s) =>
      s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "symbol" },
    );

  const open = (h: Holding) =>
    setEditing({
      symbol: h.symbol,
      price: h.hasQuote ? h.priceUsd : null,
      prevClose: h.hasQuote ? h.prevCloseUsd : null,
      source: source[h.symbol] ?? "none",
    });

  const td = "px-2 py-2 text-right tabular-nums whitespace-nowrap";

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Holdings</h2>
      <p className="text-muted text-xs">
        Prices in USD. Select a symbol to set its price manually.
      </p>
      <div className="border-border overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-border text-muted border-b">
              {COLUMNS.map(([key, label]) => (
                <th
                  key={key}
                  scope="col"
                  aria-sort={
                    sort.key === key
                      ? sort.desc
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                  className={`px-2 py-2 font-medium ${key === "symbol" ? "text-left" : "text-right"}`}
                >
                  <button
                    onClick={() => onSort(key)}
                    className="hover:text-foreground focus-visible:outline-accent rounded whitespace-nowrap focus-visible:outline-2"
                  >
                    {label}
                    <span aria-hidden className="inline-block w-3">
                      {sort.key === key ? (sort.desc ? "↓" : "↑") : ""}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => {
              const src = source[h.symbol] ?? "none";
              const [badge, badgeStyle] = SOURCE_BADGE[src];
              return (
                <tr
                  key={h.symbol}
                  onClick={() => open(h)}
                  className="border-border hover:bg-card cursor-pointer border-b"
                >
                  <td className="px-2 py-2">
                    {/* The button gives keyboard users the same action as clicking the row. */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        open(h);
                      }}
                      className="focus-visible:outline-accent flex flex-col items-start rounded text-left focus-visible:outline-2"
                      aria-label={`Set price for ${h.symbol}`}
                    >
                      <span className="flex items-center gap-1.5 font-semibold">
                        {h.symbol}
                        {src !== "market" && (
                          <span
                            className={`rounded px-1 text-[10px] font-semibold ${badgeStyle}`}
                          >
                            {badge}
                          </span>
                        )}
                      </span>
                      <span className="text-muted max-w-40 truncate text-xs">
                        {h.name}
                      </span>
                    </button>
                  </td>
                  <td className={td}>{fmt(h.shares, 4)}</td>
                  <td className={td}>{fmt(h.avgCostUsd, 2)}</td>
                  <td className={td}>{fmt(h.priceUsd, 2)}</td>
                  <td className={`${td} ${tone(h.todayPct)}`}>
                    {fmtPct(h.todayPct)}
                  </td>
                  <td className={td}>{fmt(h.costThb, 2)}</td>
                  <td className={td}>{fmt(h.valueThb, 2)}</td>
                  <td className={`${td} ${tone(h.unrealizedThb)}`}>
                    {fmtSigned(h.unrealizedThb, 2)}
                  </td>
                  <td className={`${td} ${tone(h.returnThbPct)}`}>
                    {fmtPct(h.returnThbPct)}
                  </td>
                  <td className={td}>{fmt(h.weight * 100, 1)}%</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <th scope="row" className="px-2 py-2 text-left">
                Total
              </th>
              <td className={td} colSpan={3} />
              <td className={`${td} ${tone(summary.todayPct)}`}>
                {fmtPct(summary.todayPct)}
              </td>
              <td className={td}>{fmt(summary.costThb, 2)}</td>
              <td className={td}>{fmt(summary.valueThb, 2)}</td>
              <td className={`${td} ${tone(summary.unrealizedThb)}`}>
                {fmtSigned(summary.unrealizedThb, 2)}
              </td>
              <td className={`${td} ${tone(summary.returnThbPct)}`}>
                {fmtPct(summary.returnThbPct)}
              </td>
              <td className={td}>100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {editing && (
        <ManualPriceDialog
          key={editing.symbol}
          row={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
