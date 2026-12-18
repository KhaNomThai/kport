import { Suspense } from "react";
import { computePositions, validateTransactions } from "@/lib/calc";
import { getUsdThbRate } from "@/lib/data/prices";
import { listSecurities, listTransactions } from "@/lib/data/transactions";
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
  const [transactions, securities, fx] = await Promise.all([
    listTransactions(db, id),
    listSecurities(db),
    getUsdThbRate(db),
  ]);
  // Saves are validated, but two tabs saving at once can still slip an
  // oversell in. Show it here, where it can be fixed, instead of crashing.
  const errors = validateTransactions(transactions);
  const { realizedBySell } =
    errors.length === 0
      ? computePositions(transactions)
      : { realizedBySell: {} };
  return (
    <>
      {errors.length > 0 && (
        <div
          role="alert"
          className="border-loss text-loss rounded-md border px-4 py-3 text-sm"
        >
          <p className="font-medium">
            This ledger has a problem. Edit or delete the transaction below to
            fix it; until then the dashboard can&apos;t show its numbers.
          </p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((e) => (
              <li key={e.transactionId + e.message}>{e.message}</li>
            ))}
          </ul>
        </div>
      )}
      <TransactionsView
        transactions={transactions}
        securities={securities}
        realizedBySell={realizedBySell}
        // Today's cached rate, else the newest trade's.
        defaultUsdThb={fx?.rate ?? transactions[0]?.usdThb ?? null}
        // The form validates the symbol like any typed one.
        addSymbol={typeof add === "string" ? add.toUpperCase() : undefined}
      />
    </>
  );
}
