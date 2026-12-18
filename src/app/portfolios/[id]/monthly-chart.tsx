"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmt } from "@/app/transactions/format";
import type { MonthlyInvested } from "@/types/portfolio";

/** "2025-03" → "Mar 25". Built from the parts so no timezone can shift the month. */
function monthLabel(ym: string) {
  const [y, m] = ym.split("-");
  const name = new Date(2000, Number(m) - 1).toLocaleString("en-US", {
    month: "short",
  });
  return `${name} ${y?.slice(2)}`;
}

export function MonthlyChart({ data }: { data: MonthlyInvested[] }) {
  const total = data.reduce((s, d) => s + d.amountThb, 0);
  const average = data.length ? total / data.length : 0;

  return (
    <section className="border-border flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Money invested per month</h2>
        <p className="text-muted text-sm tabular-nums">
          Total ฿{fmt(total, 0)} · Avg ฿{fmt(average, 0)}/month
        </p>
      </div>
      <div
        className="h-56"
        role="img"
        aria-label={`Bar chart of THB invested per month over ${data.length} months, total ${fmt(total, 0)} baht.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={monthLabel}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              minTickGap={12}
            />
            <YAxis
              tickFormatter={(v: number) => `${+(v / 1000).toFixed(1)}k`}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Tooltip
              cursor={{ fill: "var(--card)" }}
              labelFormatter={(m) => monthLabel(String(m))}
              formatter={(v) => [`฿${fmt(Number(v), 0)}`, "Invested"]}
              contentStyle={{
                background: "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Bar
              dataKey="amountThb"
              fill="var(--accent)"
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
