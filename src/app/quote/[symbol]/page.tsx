import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SymbolSearch } from "@/components/symbol-search";
import {
  computeHoldings,
  computePositions,
  validateTransactions,
} from "@/lib/calc";
import { listPortfolios } from "@/lib/data/portfolio";
import { getUsdThbRate } from "@/lib/data/prices";
import { listLedgers } from "@/lib/data/transactions";
import { fmt, fmtPct, fmtSigned, thbSigned, tone } from "@/lib/format";
import type { MarketQuote } from "@/lib/prices/finnhub";
import {
  getMetrics,
  getNews,
  getProfile,
  getQuote,
  securityInfo,
} from "@/lib/prices/market";
import { createClient } from "@/lib/supabase/server";
import { TransactionInput } from "@/lib/transactions/schema";
import { PriceChart } from "./price-chart";

const link = "text-accent text-sm hover:underline";
const card = "border-border bg-card rounded-xl border p-4";
const wide = "hidden sm:table-cell";
const usd = (n: number | null | undefined) =>
  n == null ? "—" : `$${fmt(n, 2)}`;
const bangkokTime = (unix: number) =>
  new Date(unix * 1000).toLocaleString("en-GB", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  });

/** Finnhub reports market cap in millions of USD. */
function marketCap(millions: number | null | undefined): string {
  if (!millions) return "—";
  if (millions >= 1e6) return `$${fmt(millions / 1e6, 2)}T`;
  if (millions >= 1e3) return `$${fmt(millions / 1e3, 2)}B`;
  return `$${fmt(millions, 2)}M`;
}

export default function QuotePage({ params }: PageProps<"/quote/[symbol]">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/portfolios" className={link}>
          ← Portfolios
        </Link>
        <SymbolSearch className="w-full sm:w-80" />
      </header>
      {/* Reads the session cookie, so it streams inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading quote…</p>}>
        <Quote params={params} />
      </Suspense>
    </main>
  );
}

async function Quote({ params }: Pick<PageProps<"/quote/[symbol]">, "params">) {
  const parsed = TransactionInput.shape.symbol.safeParse((await params).symbol);
  if (!parsed.success) notFound();
  const symbol = parsed.data;

  let quote: MarketQuote;
  try {
    quote = await getQuote(symbol);
  } catch (e) {
    if (e instanceof Error && /rate limit/i.test(e.message))
      return (
        <p role="alert" className="text-loss">
          Too many requests to the market data provider. Try again in a minute.
        </p>
      );
    notFound(); // Finnhub answers unknown symbols with an empty quote
  }

  // Extras are optional: a failure (or 429) hides that section, not the page.
  const [info, profile, metrics, news] = await Promise.all([
    securityInfo(symbol).catch(() => null),
    getProfile(symbol).catch(() => null),
    getMetrics(symbol).catch(() => null),
    getNews(symbol).catch(() => []),
  ]);
  const change = quote.price - quote.prevClose;

  const stats: [string, string][] = [
    ["Previous close", usd(quote.prevClose)],
    ["Day range", `${usd(quote.low)} – ${usd(quote.high)}`],
    [
      "52-week range",
      metrics?.low52 && metrics.high52
        ? `${usd(metrics.low52)} – ${usd(metrics.high52)}`
        : "—",
    ],
    ["Market cap", marketCap(profile?.marketCapM)],
    ["P/E ratio", metrics?.pe ? fmt(metrics.pe, 2) : "—"],
    [
      "Dividend yield",
      metrics?.dividendYieldPct ? `${fmt(metrics.dividendYieldPct, 2)}%` : "—",
    ],
    ["Beta", metrics?.beta ? fmt(metrics.beta, 2) : "—"],
  ];

  return (
    <>
      <section className="flex flex-col gap-1">
        <p className="text-muted text-sm">
          {symbol}
          {info?.exchange && ` · ${info.exchange}`}
          {info?.assetType === "ETF" && " · ETF"}
        </p>
        <h1 className="text-2xl font-semibold">{info?.name || symbol}</h1>
        <p className="flex flex-wrap items-baseline gap-3">
          <span className="text-4xl font-semibold tabular-nums">
            {usd(quote.price)}
          </span>
          <span className={`text-lg tabular-nums ${tone(change)}`}>
            {fmtSigned(change, 2)} ({fmtPct(change / quote.prevClose)}) today
          </span>
        </p>
        {quote.time > 0 && (
          <p className="text-muted text-xs">
            Last trade {bangkokTime(quote.time)} (Bangkok time) · free data may
            be delayed
          </p>
        )}
      </section>

      <PriceChart
        symbol={symbol}
        today={{ price: quote.price, prevClose: quote.prevClose }}
      />

      <Suspense fallback={<p className="text-muted">Loading portfolios…</p>}>
        <YourPosition symbol={symbol} quote={quote} />
      </Suspense>

      <div className="grid gap-6 md:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Key stats</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {stats.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={card}>
          <h2 className="mb-3 font-semibold">About</h2>
          {profile ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted">Industry</dt>
              <dd className="text-right">{profile.industry || "—"}</dd>
              <dt className="text-muted">Country</dt>
              <dd className="text-right">{profile.country || "—"}</dd>
              <dt className="text-muted">IPO date</dt>
              <dd className="text-right">{profile.ipo || "—"}</dd>
              {profile.weburl && (
                <>
                  <dt className="text-muted">Website</dt>
                  <dd className="truncate text-right">
                    <a
                      href={profile.weburl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={link}
                    >
                      {new URL(profile.weburl).hostname}
                    </a>
                  </dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-muted text-sm">
              No company profile (ETFs don&apos;t have one).
            </p>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">News</h2>
        {news.length === 0 ? (
          <p className="text-muted text-sm">No news in the last 7 days.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {news.map((n) => (
              <li key={n.id}>
                <a
                  href={n.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  {n.headline}
                </a>
                <p className="text-muted text-xs">
                  {n.source} · {bangkokTime(n.datetime)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** This symbol in each of the user's portfolios, computed from their ledgers. */
async function YourPosition({
  symbol,
  quote,
}: {
  symbol: string;
  quote: MarketQuote;
}) {
  const db = await createClient();
  // Average cost is per symbol, so this symbol's trades alone (one query for
  // every portfolio) give the same numbers as the dashboard.
  const [portfolios, fx, ledgers] = await Promise.all([
    listPortfolios(db),
    getUsdThbRate(db),
    listLedgers(db, { symbol }),
  ]);
  const rows = portfolios.map((p) => {
    const ledger = ledgers.get(p.id) ?? [];
    // A broken ledger shows on its Transactions page; here it just has no numbers.
    const broken = validateTransactions(ledger).length > 0;
    const [holding] = broken
      ? []
      : computeHoldings(
          computePositions(ledger).positions,
          [{ symbol, ...quote, fetchedAt: "" }],
          [],
          fx?.rate ?? ledger[0]?.usdThb ?? 0,
        );
    return { ...p, holding, broken };
  });

  return (
    <section className={card}>
      <h2 className="mb-3 font-semibold">Your position</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-muted text-left">
            <tr>
              <th className="py-1 pr-4 font-medium">Portfolio</th>
              {/* Shares and avg cost give way on phones so the row fits without scrolling. */}
              <th className={`${wide} py-1 pr-4 text-right font-medium`}>
                Shares
              </th>
              <th className={`${wide} py-1 pr-4 text-right font-medium`}>
                Avg cost
              </th>
              <th className="py-1 pr-4 text-right font-medium">Market value</th>
              <th className="py-1 pr-4 text-right font-medium">
                Unrealized gain
              </th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, name, holding: h, broken }) => (
              <tr key={id} className="border-border border-t">
                <td className="py-2 pr-4">
                  <Link href={`/portfolios/${id}`} className="hover:underline">
                    {name}
                  </Link>
                  {broken && (
                    <span className="text-loss block text-xs">
                      Ledger needs fixing
                    </span>
                  )}
                </td>
                <td className={`${wide} py-2 pr-4 text-right tabular-nums`}>
                  {h ? fmt(h.shares, 4) : "—"}
                </td>
                <td className={`${wide} py-2 pr-4 text-right tabular-nums`}>
                  {h ? usd(h.avgCostUsd) : "—"}
                </td>
                <td className="py-2 pr-4 text-right tabular-nums">
                  {h ? `฿${fmt(h.valueThb, 2)}` : "—"}
                </td>
                <td
                  className={`py-2 pr-4 text-right tabular-nums ${h ? tone(h.unrealizedThb) : ""}`}
                >
                  {h ? (
                    <>
                      {thbSigned(h.unrealizedThb, 2)}{" "}
                      {/* Own line on phones, beside the amount from sm up. */}
                      <span className="block sm:inline">
                        ({fmtPct(h.returnThbPct)})
                      </span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="py-2 text-right">
                  <Link
                    href={`/portfolios/${id}/transactions?add=${encodeURIComponent(symbol)}`}
                    className={`${link} whitespace-nowrap`}
                  >
                    + Add
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
