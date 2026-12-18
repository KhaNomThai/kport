// Static dashboard sections: Server Components, so they ship no JavaScript.
import type { ReactNode } from "react";
import { fmt, fmtPct, fmtSigned, tone } from "@/app/transactions/format";
import type {
  AllocationSlice,
  Holding,
  PortfolioSummary,
} from "@/types/portfolio";

const card = "border-border rounded-lg border p-4";

/** ฿ with sign for gains: "+฿1,234" / "-฿56". */
const thbSigned = (n: number, dp = 0) =>
  (n < 0 ? "-" : n > 0 ? "+" : "") + "฿" + fmt(Math.abs(n), dp);

// Mid tones that read on both light and dark backgrounds with black text;
// green/red are left out so allocation never looks like gain/loss.
const PALETTE = [
  "#60a5fa",
  "#a78bfa",
  "#fbbf24",
  "#2dd4bf",
  "#f472b6",
  "#818cf8",
  "#fb923c",
  "#22d3ee",
  "#a3e635",
  "#94a3b8",
];

export function Hero({ s }: { s: PortfolioSummary }) {
  // Total gain = still-held gain + gain already locked in by selling.
  const totalThb = s.unrealizedThb + s.realizedThb;
  // shortcut: % is over the cost still held, so it overstates once big sells happen; switch to a money-weighted return if that matters.
  const totalPct = s.costThb ? totalThb / s.costThb : 0;
  return (
    <section className="flex flex-col gap-1">
      <p className="text-muted text-sm">Market value</p>
      <p className="text-4xl font-semibold tabular-nums sm:text-5xl">
        ฿{fmt(s.valueThb, 0)}
      </p>
      <p className="text-muted tabular-nums">${fmt(s.valueUsd, 2)}</p>
      <p className={`text-lg font-medium tabular-nums ${tone(totalThb)}`}>
        {thbSigned(totalThb)} ({fmtPct(totalPct)}){" "}
        <span className="text-muted text-sm font-normal">total gain</span>
      </p>
    </section>
  );
}

function Kpi({
  label,
  value,
  sub,
  valueTone = "",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  valueTone?: string;
}) {
  return (
    <div className={`${card} flex flex-col gap-0.5`}>
      <dt className="text-muted text-xs">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${valueTone}`}>
        {value}
      </dd>
      {sub && <dd className="text-muted text-xs tabular-nums">{sub}</dd>}
    </div>
  );
}

export function KpiRow({ s, fxNow }: { s: PortfolioSummary; fxNow: number }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Kpi
        label="Cost basis"
        value={`฿${fmt(s.costThb, 0)}`}
        sub={`$${fmt(s.costUsd, 2)}`}
      />
      <Kpi
        label="Unrealized gain"
        value={thbSigned(s.unrealizedThb)}
        valueTone={tone(s.unrealizedThb)}
        sub={fmtPct(s.returnThbPct)}
      />
      <Kpi
        label="Today"
        value={thbSigned(s.todayThb)}
        valueTone={tone(s.todayThb)}
        sub={fmtPct(s.todayPct)}
      />
      <Kpi
        label="Return (USD)"
        value={fmtPct(s.returnUsdPct)}
        valueTone={tone(s.returnUsdPct)}
        sub={`${fmtSigned(s.unrealizedUsd, 2)} USD`}
      />
      <Kpi
        label="Realized gain"
        value={thbSigned(s.realizedThb)}
        valueTone={tone(s.realizedThb)}
        sub={`${fmtSigned(s.realizedUsd, 2)} USD`}
      />
      <Kpi
        label="USD/THB now"
        value={fmt(fxNow, 2)}
        sub={`Avg buy ${fmt(s.avgBuyFx, 2)}`}
      />
    </dl>
  );
}

export function AllocationStrip({ holdings }: { holdings: Holding[] }) {
  const sorted = [...holdings].sort((a, b) => b.weight - a.weight);
  const describe = sorted
    .map((h) => `${h.symbol} ${fmt(h.weight * 100, 1)}%`)
    .join(", ");
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-muted text-sm">Allocation</h2>
      <div
        role="img"
        aria-label={`Allocation by holding: ${describe}`}
        className="flex h-8 w-full overflow-hidden rounded-md"
      >
        {sorted.map((h, i) => (
          <div
            key={h.symbol}
            title={`${h.symbol} ${fmt(h.weight * 100, 1)}%`}
            style={{
              width: `${h.weight * 100}%`,
              background: PALETTE[i % PALETTE.length],
            }}
            className="flex items-center justify-center overflow-hidden border-r border-black/20 text-[11px] font-semibold text-black last:border-r-0"
          >
            {/* Only label segments wide enough to fit the text. */}
            {h.weight >= 0.07 && h.symbol}
          </div>
        ))}
      </div>
    </section>
  );
}

export function GainSources({
  s,
  buys,
  sells,
}: {
  s: PortfolioSummary;
  buys: number;
  sells: number;
}) {
  const rows: [string, number][] = [
    ["From stock prices", s.gainFromPriceThb],
    ["From exchange rate", s.gainFromFxThb],
  ];
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <h2 className="font-semibold">Where the gain comes from</h2>
      <dl className="flex flex-col gap-1.5 text-sm">
        {rows.map(([label, v]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="text-muted">{label}</dt>
            <dd className={`tabular-nums ${tone(v)}`}>{thbSigned(v, 2)}</dd>
          </div>
        ))}
        <div className="border-border flex justify-between gap-2 border-t pt-1.5 font-semibold">
          <dt>Unrealized total</dt>
          <dd className={`tabular-nums ${tone(s.unrealizedThb)}`}>
            {thbSigned(s.unrealizedThb, 2)}
          </dd>
        </div>
      </dl>
      <p className="text-muted text-xs tabular-nums">
        Avg buy FX {fmt(s.avgBuyFx, 4)} · {buys} buys · {sells} sells
      </p>
    </section>
  );
}

export function AllocationBars({
  title,
  slices,
}: {
  title: string;
  slices: AllocationSlice[];
}) {
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <h2 className="font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2 text-sm">
        {slices.map((sl) => (
          <li key={sl.key} className="flex flex-col gap-1">
            <div className="flex justify-between gap-2">
              <span>{sl.key}</span>
              <span className="text-muted tabular-nums">
                {fmt(sl.weight * 100, 1)}%
              </span>
            </div>
            <div className="bg-card h-2 overflow-hidden rounded" aria-hidden>
              <div
                className="bg-accent h-full rounded"
                style={{ width: `${sl.weight * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MoverList({
  title,
  items,
  pct,
  thb,
}: {
  title: string;
  items: Holding[];
  pct: (h: Holding) => number;
  thb: (h: Holding) => number;
}) {
  return (
    <section className={`${card} flex flex-col gap-2`}>
      <h2 className="font-semibold">{title}</h2>
      <ol className="flex flex-col gap-1.5 text-sm">
        {items.map((h) => (
          <li key={h.symbol} className="flex justify-between gap-2">
            <span className="font-medium">{h.symbol}</span>
            <span className={`tabular-nums ${tone(pct(h))}`}>
              {fmtPct(pct(h))}{" "}
              <span className="text-muted text-xs">{thbSigned(thb(h))}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Performers({ holdings }: { holdings: Holding[] }) {
  // Only priced holdings: a missing quote shows 0% and would rank misleadingly.
  const priced = holdings.filter((h) => h.hasQuote);
  const byReturn = [...priced].sort((a, b) => b.returnThbPct - a.returnThbPct);
  const n = Math.min(3, Math.floor(byReturn.length / 2)) || 1;
  const moves = [...priced]
    .sort((a, b) => Math.abs(b.todayPct) - Math.abs(a.todayPct))
    .slice(0, 3);
  if (priced.length === 0) return null;
  const ret = (h: Holding) => h.returnThbPct;
  const gain = (h: Holding) => h.unrealizedThb;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <MoverList
        title="Best performers"
        items={byReturn.slice(0, n)}
        pct={ret}
        thb={gain}
      />
      <MoverList
        title="Worst performers"
        items={byReturn.slice(-n).reverse()}
        pct={ret}
        thb={gain}
      />
      <MoverList
        title="Biggest moves today"
        items={moves}
        pct={(h) => h.todayPct}
        thb={(h) => h.todayThb}
      />
    </div>
  );
}
