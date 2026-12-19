"use client";

import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { fmt } from "@/lib/format";
import type { PriceSource } from "@/lib/prices/resolve";
import {
  type PriceActionResult,
  removeManualPrice,
  saveManualPrice,
} from "./actions";

/** What the manual price dialog needs to know about one holding. */
export interface PriceTarget {
  symbol: string;
  price: number | null;
  prevClose: number | null;
  source: PriceSource;
}

interface Props {
  fx: { rate: number; fetchedAt: string } | null;
  lastUpdated: string | null;
}

const btn =
  "border-border hover:bg-card rounded-md border px-2.5 py-1 text-sm disabled:opacity-60";

export const SOURCE_BADGE: Record<PriceSource, [string, string]> = {
  market: ["Market", "bg-gain/15 text-gain"],
  manual: ["Manual", "bg-accent/15 text-accent"],
  none: ["No price yet", "bg-loss/15 text-loss"],
};

/**
 * Pinned to Bangkok time, like the quote page. Without a fixed timeZone the
 * server renders UTC, and the client keeps that text on hydration.
 */
function BangkokTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso}>
      {new Date(iso).toLocaleString("en-GB", {
        timeZone: "Asia/Bangkok",
        dateStyle: "medium",
        timeStyle: "short",
      })}
    </time>
  );
}

export function PricesBar({ fx, lastUpdated }: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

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
        <span className="text-muted text-sm">
          Last updated:{" "}
          {lastUpdated ? <BangkokTime iso={lastUpdated} /> : "never"}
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
    </section>
  );
}

export function ManualPriceDialog({
  row,
  onClose,
}: {
  row: PriceTarget;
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
  const [clearing, startClear] = useTransition();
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
            defaultValue={row.price ?? ""}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Previous close (USD, optional)
          <input
            name="prevClose"
            inputMode="decimal"
            defaultValue={row.prevClose ?? ""}
            className={input}
          />
        </label>
        {state && !state.ok && (
          <p role="alert" className="text-loss text-sm">
            {state.error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {row.source === "manual" && (
            <button
              type="button"
              disabled={clearing}
              onClick={() =>
                startClear(async () => {
                  const res = await removeManualPrice(row.symbol);
                  if (res.ok) dialog.current?.close();
                })
              }
              className="border-border hover:bg-card mr-auto rounded-md border px-4 py-2 disabled:opacity-60"
            >
              {clearing ? "Clearing…" : "Use market price"}
            </button>
          )}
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
