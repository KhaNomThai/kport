"use client";

import { useParams } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { checkLedgerChange, sharesHeld } from "@/lib/transactions/ledger";
import { TransactionInput } from "@/lib/transactions/schema";
import { SymbolSearch } from "@/components/symbol-search";
import type { Security, Transaction, TransactionType } from "@/types/portfolio";
import { type ActionResult, saveTransaction } from "./actions";
import { fmt } from "@/lib/format";

interface Props {
  editing: Transaction | null;
  transactions: Transaction[];
  securities: Security[];
  defaultUsdThb: number | null;
  /** Open a new BUY for this symbol (from the quote page's "Add to portfolio"). */
  initialSymbol?: string;
  onClose: () => void;
}

/** Today in the user's own timezone (not UTC), as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Up to `dp` decimals without trailing zeros; "" when not computable. */
const toField = (n: number, dp: number) =>
  Number.isFinite(n) && n > 0 ? String(Number(n.toFixed(dp))) : "";

interface Lookup {
  security: Security;
  price: number | null;
}

/** Name/type/sector/exchange + latest price; null when unavailable (typing still works). */
async function lookupSymbol(sym: string): Promise<Lookup | null> {
  try {
    const res = await fetch(`/api/security?symbol=${encodeURIComponent(sym)}`);
    return res.ok ? ((await res.json()) as Lookup) : null;
  } catch {
    return null;
  }
}

const input = "border-border bg-card w-full rounded-md border px-3 py-2";
const label = "flex flex-col gap-1 text-sm font-medium";

export function TransactionForm({
  editing,
  transactions,
  securities,
  defaultUsdThb,
  initialSymbol,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { id: portfolioId } = useParams<{ id: string }>();
  // showModal() gives a real modal: focus trap, Esc to close, backdrop.
  useEffect(() => dialog.current?.showModal(), []);

  const [type, setType] = useState<TransactionType>(editing?.type ?? "BUY");
  const [date, setDate] = useState(editing?.date ?? localToday);
  const [symbol, setSymbol] = useState(editing?.symbol ?? initialSymbol ?? "");
  // Details looked up for a picked symbol: prefill the "New symbol" fields.
  const [prefill, setPrefill] = useState<Security | null>(null);
  const [price, setPrice] = useState(editing ? String(editing.priceUsd) : "");
  const [qty, setQty] = useState(editing ? String(editing.quantity) : "");
  const [amount, setAmount] = useState(
    editing ? toField(editing.quantity * editing.priceUsd, 2) : "",
  );
  const [fee, setFee] = useState(editing ? String(editing.feeUsd) : "");
  const [fx, setFx] = useState(
    editing ? String(editing.usdThb) : String(defaultUsdThb ?? ""),
  );
  // Which of quantity/amount the user typed last: that one drives the other.
  const [driver, setDriver] = useState<"qty" | "amount">("qty");

  const [state, formAction, pending] = useActionState<
    ActionResult | null,
    FormData
  >(async (prev, form) => {
    const res = await saveTransaction(prev, form);
    if (res.ok) onClose();
    return res;
  }, null);

  const onQty = (v: string) => {
    setQty(v);
    setDriver("qty");
    setAmount(toField(Number(v) * Number(price), 2));
  };
  const onAmount = (v: string) => {
    setAmount(v);
    setDriver("amount");
    setQty(toField(Number(v) / Number(price), 7));
  };
  const onPrice = (v: string) => {
    setPrice(v);
    if (driver === "qty") setAmount(toField(Number(qty) * Number(v), 2));
    else setQty(toField(Number(amount) / Number(v), 7));
  };

  /** Fills the new-symbol fields (and today's price) from a market lookup. */
  const applyLookup = (info: Lookup | null) => {
    if (!info) return;
    setPrefill(info.security);
    // Today's price only fits a trade made today; older dates need the real fill price.
    if (info.price && date === localToday() && !price)
      onPrice(String(info.price));
  };

  const pickSymbol = (sym: string) => {
    setSymbol(sym);
    void lookupSymbol(sym).then(applyLookup);
  };

  // Arrived from "Add to portfolio": look the symbol up once on open.
  useEffect(() => {
    if (initialSymbol) void lookupSymbol(initialSymbol).then(applyLookup);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, []);

  // Live validation with the same schema + ledger rule the server uses.
  const parsed = TransactionInput.safeParse({
    date,
    type,
    symbol,
    quantity: qty,
    priceUsd: price,
    feeUsd: fee || 0,
    usdThb: fx,
  });
  const sym = symbol.trim().toUpperCase();
  const isNewSymbol = sym !== "" && !securities.some((s) => s.symbol === sym);
  const fill = prefill?.symbol === sym ? prefill : null;
  const held =
    type === "SELL" && sym
      ? sharesHeld(transactions, sym, date, editing?.id)
      : null;
  const ledgerError = parsed.success
    ? checkLedgerChange(transactions, {
        kind: "upsert",
        tx: { id: editing?.id ?? "new", seq: editing?.seq, ...parsed.data },
      })
    : null;

  const t = parsed.success ? parsed.data : null;
  const totalThb = t
    ? (t.quantity * t.priceUsd + (t.type === "BUY" ? t.feeUsd : -t.feeUsd)) *
      t.usdThb
    : null;

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="bg-background text-foreground border-border m-auto w-full max-w-lg rounded-xl border p-0 backdrop:bg-black/50"
    >
      <form action={formAction} className="flex flex-col gap-4 p-5">
        <h2 className="text-lg font-semibold">
          {editing ? "Edit transaction" : "Add transaction"}
        </h2>
        <input type="hidden" name="portfolioId" value={portfolioId} />
        {editing && <input type="hidden" name="id" value={editing.id} />}

        <fieldset className="grid grid-cols-2 gap-2" aria-label="Type">
          {(["BUY", "SELL"] as const).map((v) => (
            <label
              key={v}
              // The radio itself is hidden, so its keyboard focus shows on the label.
              className={`has-[:focus-visible]:outline-accent cursor-pointer rounded-md border py-2 text-center font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
                type === v
                  ? v === "BUY"
                    ? "border-gain bg-gain/15 text-gain"
                    : "border-loss bg-loss/15 text-loss"
                  : "border-border text-muted"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={v}
                checked={type === v}
                onChange={() => setType(v)}
                className="sr-only"
              />
              {v}
            </label>
          ))}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Date
            <input
              type="date"
              name="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={input}
            />
          </label>
          <div className={label}>
            Symbol
            <SymbolSearch
              name="symbol"
              required
              placeholder="NVDA"
              value={symbol}
              onValueChange={(v) => setSymbol(v.toUpperCase())}
              onPick={pickSymbol}
            />
          </div>
        </div>

        {held !== null && (
          <p className="text-muted text-sm">
            Holding {fmt(held, 7)} {sym} shares on {date}
          </p>
        )}

        {isNewSymbol && (
          <fieldset
            // Remount when a lookup lands so the defaultValues below apply.
            key={prefill?.symbol === sym ? sym : "manual"}
            className="border-border grid grid-cols-2 gap-3 rounded-md border p-3"
          >
            <legend className="text-muted px-1 text-sm">
              New symbol: {sym}
            </legend>
            <label className={label}>
              Name
              <input name="name" defaultValue={fill?.name} className={input} />
            </label>
            <label className={label}>
              Asset type
              <select
                name="assetType"
                required
                defaultValue={fill?.assetType ?? "Stock"}
                className={input}
              >
                <option>Stock</option>
                <option>ETF</option>
              </select>
            </label>
            <label className={label}>
              Sector
              <input
                name="sector"
                placeholder="Unknown"
                defaultValue={fill?.sector}
                className={input}
              />
            </label>
            <label className={label}>
              Exchange
              <input
                name="exchange"
                placeholder="NASDAQ"
                defaultValue={fill?.exchange}
                className={input}
              />
            </label>
          </fieldset>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Price (USD)
            <input
              name="priceUsd"
              inputMode="decimal"
              required
              value={price}
              onChange={(e) => onPrice(e.target.value)}
              className={input}
            />
          </label>
          <label className={label}>
            USD/THB
            <input
              name="usdThb"
              inputMode="decimal"
              required
              value={fx}
              onChange={(e) => setFx(e.target.value)}
              className={input}
            />
          </label>
          <label className={label}>
            Quantity
            <input
              name="quantity"
              inputMode="decimal"
              required
              value={qty}
              onChange={(e) => onQty(e.target.value)}
              className={input}
            />
          </label>
          <label className={label}>
            Amount (USD)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => onAmount(e.target.value)}
              className={input}
            />
          </label>
          <label className={label}>
            Fee (USD)
            <input
              name="feeUsd"
              inputMode="decimal"
              placeholder="0"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className={input}
            />
          </label>
          <div className={label}>
            Total (THB, incl. fee)
            <output className="py-2 text-lg tabular-nums">
              {totalThb === null ? "—" : fmt(totalThb, 2)}
            </output>
          </div>
        </div>

        {(ledgerError || (state && !state.ok)) && (
          <p role="alert" className="text-loss text-sm">
            {ledgerError ?? (state && !state.ok ? state.error : "")}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="border-border hover:bg-card rounded-md border px-4 py-2"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending || !parsed.success || !!ledgerError}
            className="bg-accent rounded-md px-4 py-2 font-medium text-white disabled:opacity-60 dark:text-black"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
