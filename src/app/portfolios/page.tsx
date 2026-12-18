import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { SymbolSearch } from "@/components/symbol-search";
import { combineSummaries } from "@/lib/calc";
import { listPortfolios, loadPortfolios } from "@/lib/data/portfolio";
import { fmt, fmtPct, tone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { NewPortfolioForm } from "./portfolio-forms";

const link = "text-accent text-sm hover:underline";
const thb = (n: number) => `฿${fmt(n, 0)}`;
const thbSigned = (n: number) => `${n < 0 ? "-" : "+"}฿${fmt(Math.abs(n), 0)}`;

export default function PortfoliosPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Portfolios</h1>
        <div className="flex flex-wrap items-center gap-4">
          <SymbolSearch className="w-full sm:w-64" />
          <Link href="/account" className={link}>
            Account
          </Link>
          <SignOutButton />
        </div>
      </header>
      {/* Reads the session cookie, so it streams inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading portfolios…</p>}>
        <Overview />
      </Suspense>
      <section className="flex max-w-md flex-col gap-2">
        <h2 className="font-medium">New portfolio</h2>
        <NewPortfolioForm />
      </section>
    </main>
  );
}

async function Overview() {
  const db = await createClient();
  // Each portfolio keeps its own average cost, so they are computed apart
  // (loadPortfolios) and only the summaries are combined.
  const [portfolios, byId] = await Promise.all([
    listPortfolios(db),
    loadPortfolios(db),
  ]);
  const loaded = portfolios.map((p) => ({ ...p, data: byId.get(p.id) }));
  const totals = combineSummaries(
    loaded.flatMap((p) => (p.data?.status === "ok" ? [p.data.summary] : [])),
  );

  if (portfolios.length === 0)
    return <p className="text-muted">No portfolios yet. Create one below.</p>;

  return (
    <>
      <section className="flex flex-col gap-1">
        <p className="text-muted text-sm">All portfolios</p>
        <p className="text-4xl font-semibold tabular-nums">
          {thb(totals.valueThb)}
        </p>
        <p className={`tabular-nums ${tone(totals.unrealizedThb)}`}>
          {thbSigned(totals.unrealizedThb)} ({fmtPct(totals.returnThbPct)}){" "}
          <span className="text-muted text-sm">unrealized</span>
        </p>
        <p className={`text-sm tabular-nums ${tone(totals.todayThb)}`}>
          {thbSigned(totals.todayThb)} ({fmtPct(totals.todayPct)}){" "}
          <span className="text-muted">today</span>
        </p>
      </section>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {loaded.map(({ id, name, data }) => (
          <li key={id}>
            <Link
              href={`/portfolios/${id}`}
              className="border-border hover:bg-card flex h-full flex-col gap-1 rounded-lg border p-4"
            >
              <span className="font-medium">{name}</span>
              {data?.status === "invalid" ? (
                <span className="text-loss text-sm">
                  Ledger needs fixing: open it to see why
                </span>
              ) : data ? (
                <>
                  <span className="text-2xl font-semibold tabular-nums">
                    {thb(data.summary.valueThb)}
                  </span>
                  <span
                    className={`text-sm tabular-nums ${tone(data.summary.unrealizedThb)}`}
                  >
                    {thbSigned(data.summary.unrealizedThb)} (
                    {fmtPct(data.summary.returnThbPct)})
                  </span>
                  <span
                    className={`text-sm tabular-nums ${tone(data.summary.todayThb)}`}
                  >
                    {thbSigned(data.summary.todayThb)} today ·{" "}
                    {data.summary.holdingsCount} holdings
                  </span>
                </>
              ) : (
                <span className="text-muted text-sm">No transactions yet</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
