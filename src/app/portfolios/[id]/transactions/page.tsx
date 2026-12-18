import { Suspense } from "react";
import { computePositions } from "@/lib/calc";
import {
  latestUsdThb,
  listSecurities,
  listTransactions,
} from "@/lib/data/transactions";
import { createClient } from "@/lib/supabase/server";
import { TransactionsView } from "./transactions-view";

export default function TransactionsPage({
  params,
  searchParams,
}: PageProps<"/portfolios/[id]/transactions">) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Transactions</h2>
      {/* Reads cookies (the session), so it must stream inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Ledger params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Ledger({
  params,
  searchParams,
}: PageProps<"/portfolios/[id]/transactions">) {
  const { id } = await params;
  const { add } = await searchParams;
  const db = await createClient();
  const [transactions, securities] = await Promise.all([
    listTransactions(db, id),
    listSecurities(db),
  ]);
  // The server enforces a valid ledger, so replaying it can't throw.
  const { realizedBySell } = computePositions(transactions);
  return (
    <TransactionsView
      transactions={transactions}
      securities={securities}
      realizedBySell={realizedBySell}
      defaultUsdThb={await latestUsdThb(db, transactions)}
      // The form validates the symbol like any typed one.
      addSymbol={typeof add === "string" ? add.toUpperCase() : undefined}
    />
  );
}
