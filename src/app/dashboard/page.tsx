import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { computePositions } from "@/lib/calc";
import { getUsdThbRate, listManualPrices, listQuotes } from "@/lib/data/prices";
import { listTransactions } from "@/lib/data/transactions";
import { resolveQuotes } from "@/lib/prices/resolve";
import { createClient } from "@/lib/supabase/server";
import { PricesPanel } from "./prices-panel";

// Placeholder until Step 9 builds the real dashboard.
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-6 py-16">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <Link
            href="/transactions"
            className="text-accent text-sm hover:underline"
          >
            Transactions
          </Link>
        </div>
        <SignOutButton />
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Account />
      </Suspense>
      <Suspense fallback={<p className="text-muted">Loading prices…</p>}>
        <Prices />
      </Suspense>
      <p className="text-muted">
        Coming soon: portfolio summary, holdings and charts.
      </p>
    </main>
  );
}

async function Account() {
  const supabase = await createClient();
  const [{ data: claims }, { data: portfolios }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("portfolios").select("name"),
  ]);
  return (
    <p>
      Signed in as <strong>{String(claims?.claims.email ?? "unknown")}</strong>{" "}
      · Portfolio: {portfolios?.map((p) => p.name).join(", ") || "none"}
    </p>
  );
}

async function Prices() {
  const db = await createClient();
  const positions = computePositions(
    await listTransactions(db),
  ).positions.filter((p) => p.shares > 0);
  const symbols = positions.map((p) => p.symbol);
  const [market, manual, fx] = await Promise.all([
    listQuotes(db, symbols),
    listManualPrices(db),
    getUsdThbRate(db),
  ]);
  const { quotes, source } = resolveQuotes(symbols, manual, market);
  const quoteBy = new Map(quotes.map((q) => [q.symbol, q]));
  return (
    <PricesPanel
      rows={positions.map((p) => ({
        symbol: p.symbol,
        shares: p.shares,
        avgCostUsd: p.costUsd / p.shares,
        quote: quoteBy.get(p.symbol) ?? null,
        source: source[p.symbol] ?? "none",
      }))}
      fx={fx}
      lastUpdated={
        market
          .map((q) => q.fetchedAt)
          .sort()
          .at(-1) ??
        fx?.fetchedAt ??
        null
      }
    />
  );
}
