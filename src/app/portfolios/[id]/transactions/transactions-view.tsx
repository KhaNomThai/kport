"use client";

import { useParams } from "next/navigation";
import { useState, useTransition } from "react";
import type { RealizedGain, Security, Transaction } from "@/types/portfolio";
import { deleteTransaction } from "./actions";
import { fmt, fmtSigned } from "@/lib/format";
import { TransactionForm } from "./transaction-form";

interface Props {
  transactions: Transaction[];
  securities: Security[];
  realizedBySell: Record<string, RealizedGain>;
  defaultUsdThb: number | null;
  /** ?add=SYMBOL: open the form for a new BUY of it straight away. */
  addSymbol?: string;
}

const btn =
  "border-border hover:bg-card rounded-md border px-2.5 py-1 text-sm disabled:opacity-60";

export function TransactionsView({
  transactions,
  securities,
  realizedBySell,
  defaultUsdThb,
  addSymbol,
}: Props) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"" | "BUY" | "SELL">("");
  const [editing, setEditing] = useState<Transaction | "new" | null>(
    addSymbol ? "new" : null,
  );
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  const { id: portfolioId } = useParams<{ id: string }>();

  const q = query.trim().toUpperCase();
  const rows = transactions.filter(
    (t) => (!q || t.symbol.includes(q)) && (!type || t.type === type),
  );

  const onDelete = (id: string) =>
    startDelete(async () => {
      const res = await deleteTransaction(portfolioId, id);
      setError(res.ok ? null : res.error);
      setConfirmId(null);
    });

  // Shared by the table and the mobile cards: delete needs a second click to confirm.
  const actions = (t: Transaction) =>
    confirmId === t.id ? (
      <span className="flex gap-2">
        <button
          className={`${btn} text-loss`}
          disabled={deleting}
          onClick={() => onDelete(t.id)}
        >
          {deleting ? "Deleting…" : "Confirm delete"}
        </button>
        <button className={btn} onClick={() => setConfirmId(null)}>
          Cancel
        </button>
      </span>
    ) : (
      <span className="flex gap-2">
        <button className={btn} onClick={() => setEditing(t)}>
          Edit
        </button>
        <button className={btn} onClick={() => setConfirmId(t.id)}>
          Delete
        </button>
      </span>
    );

  const cells = (t: Transaction) => {
    const amountUsd = t.quantity * t.priceUsd;
    const gain = realizedBySell[t.id]?.thb;
    return {
      Date: t.date,
      Type: (
        <span
          className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
            t.type === "BUY" ? "bg-gain/15 text-gain" : "bg-loss/15 text-loss"
          }`}
        >
          {t.type}
        </span>
      ),
      Symbol: <strong>{t.symbol}</strong>,
      Quantity: fmt(t.quantity, 7),
      "Price (USD)": fmt(t.priceUsd, 2),
      "Amount (USD)": fmt(amountUsd, 2),
      "USD/THB": fmt(t.usdThb, 4),
      "Amount (THB)": fmt(amountUsd * t.usdThb, 2),
      "Realized (THB)":
        gain === undefined ? (
          ""
        ) : (
          <span className={gain >= 0 ? "text-gain" : "text-loss"}>
            {fmtSigned(gain, 2)}
          </span>
        ),
    };
  };
  const headers = rows[0] ? Object.keys(cells(rows[0])) : [];
  const numeric = (h: string) => !["Date", "Type", "Symbol"].includes(h);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          placeholder="Search symbol"
          aria-label="Search symbol"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="border-border bg-card rounded-md border px-3 py-1.5"
        />
        <select
          aria-label="Type"
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          className="border-border bg-card rounded-md border px-3 py-1.5"
        >
          <option value="">All types</option>
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>
        <span className="text-muted text-sm">
          {rows.length} of {transactions.length} transactions
        </span>
        <button
          onClick={() => setEditing("new")}
          className="bg-accent ml-auto rounded-md px-4 py-1.5 font-medium text-white dark:text-black"
        >
          Add transaction
        </button>
      </div>

      {error && (
        <p role="alert" className="text-loss text-sm">
          {error}
        </p>
      )}

      {transactions.length === 0 ? (
        <p className="text-muted">No transactions yet. Add your first trade.</p>
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-border text-muted border-b text-left">
                  {headers.map((h) => (
                    <th
                      key={h}
                      className={`px-2 py-2 font-medium ${numeric(h) ? "text-right" : ""}`}
                    >
                      {h}
                    </th>
                  ))}
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-border border-b">
                    {Object.entries(cells(t)).map(([h, v]) => (
                      <td
                        key={h}
                        className={`px-2 py-2 whitespace-nowrap ${numeric(h) ? "text-right tabular-nums" : ""}`}
                      >
                        {v}
                      </td>
                    ))}
                    <td className="px-2 py-2">{actions(t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: each row becomes a label/value card */}
          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((t) => (
              <li
                key={t.id}
                className="border-border bg-card rounded-lg border p-3"
              >
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {Object.entries(cells(t)).map(([h, v]) =>
                    v === "" ? null : (
                      <div key={h} className="contents">
                        <dt className="text-muted">{h}</dt>
                        <dd className="text-right tabular-nums">{v}</dd>
                      </div>
                    ),
                  )}
                </dl>
                <div className="mt-3 flex justify-end">{actions(t)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing && (
        <TransactionForm
          // Remount per target so the form state starts fresh.
          key={editing === "new" ? "new" : editing.id}
          editing={editing === "new" ? null : editing}
          transactions={transactions}
          securities={securities}
          defaultUsdThb={defaultUsdThb}
          initialSymbol={editing === "new" ? addSymbol : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
