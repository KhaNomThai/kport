import Link from "next/link";
import { Suspense } from "react";
import { ExportMenu } from "@/components/export-menu";
import { SignOutButton } from "@/components/sign-out-button";
import { computePositions } from "@/lib/calc";
import {
  latestUsdThb,
  listSecurities,
  listTransactions,
} from "@/lib/data/transactions";
import { createClient } from "@/lib/supabase/server";
import { TransactionsView } from "./transactions-view";

export default function TransactionsPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <Link
            href="/dashboard"
            className="text-accent text-sm hover:underline"
          >
            Dashboard
          </Link>
          <Link href="/import" className="text-accent text-sm hover:underline">
            Import CSV
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu />
          <SignOutButton />
        </div>
      </header>
      {/* Reads cookies (the session), so it must stream inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Ledger />
      </Suspense>
    </main>
  );
}

async function Ledger() {
  const db = await createClient();
  const [transactions, securities] = await Promise.all([
    listTransactions(db),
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
