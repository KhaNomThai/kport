"use client";

import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { fmt } from "@/app/transactions/format";
import type { PriceSource } from "@/lib/prices/resolve";
import type { Quote } from "@/types/portfolio";
import {
  type PriceActionResult,
  removeManualPrice,
  saveManualPrice,
} from "./actions";

export interface PriceRow {
  symbol: string;
  shares: number;
  avgCostUsd: number;
  quote: Quote | null;
  source: PriceSource;
}

interface Props {
  rows: PriceRow[];
  fx: { rate: number; fetchedAt: string } | null;
  lastUpdated: string | null;
}

const btn =
  "border-border hover:bg-card rounded-md border px-2.5 py-1 text-sm disabled:opacity-60";

const SOURCE_BADGE: Record<PriceSource, [string, string]> = {
  market: ["Market", "bg-gain/15 text-gain"],
  manual: ["Manual", "bg-accent/15 text-accent"],
  none: ["No price yet", "bg-loss/15 text-loss"],
};

/** Shown in the viewer's own timezone; the server renders UTC, hence the warning opt-out. */
function LocalTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {new Date(iso).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })}
    </time>
  );
}

export function PricesPanel({ rows, fx, lastUpdated }: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [editing, setEditing] = useState<PriceRow | null>(null);

  const onRefresh = () =>
    startRefresh(async () => {
      const res = await fetch("/api/prices/refresh", { method: "POST" });
      const body = (await res.json()) as {
        error?: string;
        updated?: string[];
        cached?: string[];
        failed?: { symbol: string; error: string }[];
      };
      if (!res.ok) {
        setNotice({
          ok: false,
          text: body.error ?? `Refresh failed (${res.status})`,
        });
        return;
      }
      const failed = body.failed ?? [];
      setNotice({
        ok: failed.length === 0,
        text:
          `Updated ${body.updated?.length ?? 0}, cached ${body.cached?.length ?? 0}` +
          (failed.length
            ? ` · Failed: ${failed.map((f) => `${f.symbol} (${f.error})`).join(", ")}`
            : ""),
      });
      router.refresh(); // re-render the Server Components with the new cache
    });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Prices</h2>
        <span className="text-muted text-sm">
          Last updated:{" "}
          {lastUpdated ? <LocalTime iso={lastUpdated} /> : "never"}
          {fx && <> · USD/THB {fmt(fx.rate, 4)}</>}
        </span>
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className={`${btn} ml-auto`}
        >
          {refreshing ? "Updating…" : "Update prices"}
        </button>
      </div>
      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`text-sm ${notice.ok ? "text-muted" : "text-loss"}`}
        >
          {notice.text}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-muted text-sm">No open holdings.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-border text-muted border-b text-left">
                <th className="px-2 py-2 font-medium">Symbol</th>
                <th className="px-2 py-2 text-right font-medium">
                  Price (USD)
                </th>
                <th className="px-2 py-2 text-right font-medium">Prev close</th>
                <th className="px-2 py-2 font-medium">Source</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const [label, style] = SOURCE_BADGE[r.source];
                return (
                  <tr key={r.symbol} className="border-border border-b">
                    <td className="px-2 py-1.5 font-semibold">{r.symbol}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {/* No price: value falls back to avg cost (Step 9 uses the same rule). */}
                      {fmt(r.quote?.price ?? r.avgCostUsd, 2)}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {r.quote ? fmt(r.quote.prevClose, 2) : "—"}
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-semibold ${style}`}
                      >
                        {label}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <ManualActions row={r} onEdit={() => setEditing(r)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ManualPriceDialog
          key={editing.symbol}
          row={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function ManualActions({ row, onEdit }: { row: PriceRow; onEdit: () => void }) {
  const [pending, start] = useTransition();
  return (
    <span className="flex justify-end gap-2">
      <button className={btn} onClick={onEdit}>
        Set price
      </button>
      {row.source === "manual" && (
        <button
          className={btn}
          disabled={pending}
          onClick={() =>
            start(async () => void (await removeManualPrice(row.symbol)))
          }
        >
          Clear
        </button>
      )}
    </span>
  );
}

function ManualPriceDialog({
  row,
  onClose,
}: {
  row: PriceRow;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const [state, action, pending] = useActionState<
    PriceActionResult | null,
    FormData
  >(async (prev, form) => {
    const res = await saveManualPrice(prev, form);
    if (res.ok) onClose();
    return res;
  }, null);
  const input = "border-border bg-card w-full rounded-md border px-3 py-2";

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="bg-background text-foreground border-border m-auto w-full max-w-sm rounded-xl border p-0 backdrop:bg-black/50"
    >
      <form action={action} className="flex flex-col gap-4 p-5">
        <h2 className="text-lg font-semibold">Manual price · {row.symbol}</h2>
        <p className="text-muted text-sm">
          Overrides the market price until you clear it.
        </p>
        <input type="hidden" name="symbol" value={row.symbol} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          Price (USD)
          <input
            name="price"
            inputMode="decimal"
            required
            defaultValue={row.quote?.price ?? ""}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Previous close (USD, optional)
          <input
            name="prevClose"
            inputMode="decimal"
            defaultValue={row.quote?.prevClose ?? ""}
            className={input}
          />
        </label>
        {state && !state.ok && (
          <p role="alert" className="text-loss text-sm">
            {state.error}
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
            disabled={pending}
            className="bg-accent rounded-md px-4 py-2 font-medium text-white disabled:opacity-60 dark:text-black"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
