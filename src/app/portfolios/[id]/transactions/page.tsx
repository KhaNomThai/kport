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
}: PageProps<"/portfolios/[id]/transactions">) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Transactions</h2>
      {/* Reads cookies (the session), so it must stream inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Ledger params={params} />
      </Suspense>
    </section>
  );
}

async function Ledger({
  params,
}: Pick<PageProps<"/portfolios/[id]/transactions">, "params">) {
  const { id } = await params;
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
    />
  );
}
