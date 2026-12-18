import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import {
  computeHoldings,
  computePositions,
  computeSummary,
  monthlyInvested,
} from "@/lib/calc";
import { getUsdThbRate, listManualPrices, listQuotes } from "@/lib/data/prices";
import { listSecurities, listTransactions } from "@/lib/data/transactions";
import { resolveQuotes } from "@/lib/prices/resolve";
import { createClient } from "@/lib/supabase/server";
import { HoldingsTable } from "./holdings-table";
import { MonthlyChart } from "./monthly-chart";
import { PricesBar } from "./prices-panel";
import {
  AllocationBars,
  AllocationStrip,
  GainSources,
  Hero,
  KpiRow,
  Performers,
} from "./sections";

const link = "text-accent text-sm hover:underline";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <nav className="flex items-baseline gap-4">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <Link href="/transactions" className={link}>
            Transactions
          </Link>
          <Link href="/import" className={link}>
            Import
          </Link>
        </nav>
        <SignOutButton />
      </header>
      {/* Data reads cookies (the user's session), so it must stream inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading portfolio…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  const db = await createClient();
  const [ledger, securities, manual, fx] = await Promise.all([
    listTransactions(db),
    listSecurities(db),
    listManualPrices(db),
    getUsdThbRate(db),
  ]);

  if (ledger.length === 0)
    return (
      <section className="border-border flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">No transactions yet</h2>
        <p className="text-muted max-w-sm text-sm">
          Your holdings and charts are built from your trades. Add your first
          one, or import a CSV exported from your spreadsheet.
        </p>
        <div className="flex gap-4">
          <Link href="/transactions" className={link}>
            Add a transaction
          </Link>
          <Link href="/import" className={link}>
            Import CSV
          </Link>
        </div>
      </section>
    );

  const { positions } = computePositions(ledger);
  const symbols = positions.filter((p) => p.shares > 0).map((p) => p.symbol);
  const market = await listQuotes(db, symbols);
  const { quotes, source } = resolveQuotes(symbols, manual, market);
  // No cached FX yet: the newest trade's rate is the best estimate we have.
  const fxNow = fx?.rate ?? ledger[0]!.usdThb;

  const holdings = computeHoldings(positions, quotes, securities, fxNow);
  const summary = computeSummary(holdings, positions, fxNow);
  // Current month in Thai time, so the chart reaches "this month" before UTC does.
  const thisMonth = new Date()
    .toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" })
    .slice(0, 7);
  const monthly = monthlyInvested(ledger, thisMonth);
  const buys = ledger.filter((t) => t.type === "BUY").length;

  const lastUpdated =
    market
      .map((q) => q.fetchedAt)
      .sort()
      .at(-1) ??
    fx?.fetchedAt ??
    null;

  return (
    <>
      <PricesBar fx={fx} lastUpdated={lastUpdated} />
      <Hero s={summary} />
      <KpiRow s={summary} fxNow={fxNow} />
      <AllocationStrip holdings={holdings} />
      <div className="grid gap-3 md:grid-cols-3">
        <GainSources s={summary} buys={buys} sells={ledger.length - buys} />
        <AllocationBars title="By sector" slices={summary.allocationBySector} />
        <AllocationBars
          title="By asset type"
          slices={summary.allocationByAssetType}
        />
      </div>
      <Performers holdings={holdings} />
      <HoldingsTable holdings={holdings} source={source} summary={summary} />
      <MonthlyChart data={monthly} />
    </>
  );
}
