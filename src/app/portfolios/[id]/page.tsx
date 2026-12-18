import Link from "next/link";
import { Suspense } from "react";
import { loadPortfolio } from "@/lib/data/portfolio";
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

export default function DashboardPage({
  params,
}: PageProps<"/portfolios/[id]">) {
  return (
    /* Data reads cookies (the user's session), so it must stream inside Suspense. */
    <Suspense fallback={<p className="text-muted">Loading portfolio…</p>}>
      <Dashboard params={params} />
    </Suspense>
  );
}

async function Dashboard({
  params,
}: Pick<PageProps<"/portfolios/[id]">, "params">) {
  const { id } = await params;
  const data = await loadPortfolio(await createClient(), id);

  if (!data)
    return (
      <section className="border-border flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">No transactions yet</h2>
        <p className="text-muted max-w-sm text-sm">
          Your holdings and charts are built from your trades. Add your first
          one, or import a CSV exported from your spreadsheet.
        </p>
        <div className="flex gap-4">
          <Link href={`/portfolios/${id}/transactions`} className={link}>
            Add a transaction
          </Link>
          <Link href={`/portfolios/${id}/import`} className={link}>
            Import CSV
          </Link>
        </div>
      </section>
    );

  if (data.status === "invalid")
    return (
      <section
        role="alert"
        className="border-loss flex flex-col gap-3 rounded-lg border px-6 py-6"
      >
        <h2 className="text-loss text-lg font-semibold">
          This portfolio&apos;s ledger has a problem
        </h2>
        <p className="text-muted text-sm">
          The numbers can&apos;t be computed until it is fixed. Edit or delete
          the transaction below on the Transactions page.
        </p>
        <ul className="list-disc pl-5 text-sm">
          {data.errors.map((e) => (
            <li key={e.transactionId + e.message}>{e.message}</li>
          ))}
        </ul>
        <Link href={`/portfolios/${id}/transactions`} className={link}>
          Go to Transactions
        </Link>
      </section>
    );

  const { ledger, fx, market, source, fxNow, holdings, summary, monthly } =
    data;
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
