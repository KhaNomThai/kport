"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useTransition } from "react";
import { fmt } from "@/lib/format";
import type { RowStatus } from "@/lib/import/preview";
import {
  type ImportPreview,
  type ImportResult,
  commitImport,
  previewImport,
} from "./actions";

const FORMAT_LABEL = {
  sheet: "Google Sheet · Transactions",
  kport: "KPort export",
  tickers: "Google Sheet · Tickers",
  backup: "KPort backup (JSON)",
};

const STATUS_STYLE: Record<RowStatus, string> = {
  new: "bg-gain/15 text-gain",
  duplicate: "bg-muted/15 text-muted",
  error: "bg-loss/15 text-loss",
};

export function ImportView() {
  const [text, setText] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();
  const { id: portfolioId } = useParams<{ id: string }>();

  const onFile = (file: File | undefined) => {
    setPreview(null);
    setResult(null);
    if (!file) return;
    start(async () => {
      const csv = await file.text();
      setText(csv);
      setPreview(await previewImport(portfolioId, csv));
    });
  };

  const onImport = () =>
    text !== null &&
    start(async () => setResult(await commitImport(portfolioId, text)));

  const count = (s: RowStatus) =>
    preview?.ok && preview.format !== "tickers"
      ? preview.rows.filter((r) => r.status === s).length
      : 0;
  const toImport = preview?.ok
    ? preview.format === "tickers"
      ? preview.securities.length
      : count("new")
    : 0;
  const noun =
    preview?.ok && preview.format === "tickers" ? "securities" : "transactions";

  return (
    <section className="flex flex-col gap-4">
      <input
        type="file"
        accept=".csv,text/csv,.json,application/json"
        aria-label="CSV or JSON backup file"
        disabled={pending}
        onChange={(e) => onFile(e.target.files?.[0])}
        className="file:border-border file:bg-card text-sm file:mr-3 file:rounded-md file:border file:px-3 file:py-1.5"
      />

      {pending && <p className="text-muted text-sm">Working…</p>}

      {preview && !preview.ok && (
        <p role="alert" className="text-loss text-sm">
          {preview.error}
        </p>
      )}

      {preview?.ok && !result?.ok && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">
              Detected: {FORMAT_LABEL[preview.format]}
            </span>
            {preview.format !== "tickers" && (
              <span className="text-muted">
                {count("new")} new · {count("duplicate")} duplicate ·{" "}
                {count("error")} error
              </span>
            )}
            <button
              onClick={onImport}
              disabled={pending || toImport === 0}
              className="bg-accent ml-auto rounded-md px-4 py-1.5 font-medium text-white disabled:opacity-60 dark:text-black"
            >
              Import {toImport} {noun}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              {preview.format === "tickers" ? (
                <>
                  <thead>
                    <tr className="border-border text-muted border-b text-left">
                      <th className="px-2 py-2 font-medium">Symbol</th>
                      <th className="px-2 py-2 font-medium">Asset type</th>
                      <th className="px-2 py-2 font-medium">Sector</th>
                      <th className="px-2 py-2 font-medium">Name</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.securities.map((s) => (
                      <tr key={s.symbol} className="border-border border-b">
                        <td className="px-2 py-1.5 font-semibold">
                          {s.symbol}
                        </td>
                        <td className="px-2 py-1.5">{s.assetType}</td>
                        <td className="px-2 py-1.5">{s.sector}</td>
                        <td className="px-2 py-1.5">{s.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </>
              ) : (
                <>
                  <thead>
                    <tr className="border-border text-muted border-b text-left">
                      <th className="px-2 py-2 font-medium">Line</th>
                      <th className="px-2 py-2 font-medium">Status</th>
                      <th className="px-2 py-2 font-medium">Date</th>
                      <th className="px-2 py-2 font-medium">Type</th>
                      <th className="px-2 py-2 font-medium">Symbol</th>
                      <th className="px-2 py-2 text-right font-medium">
                        Quantity
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        Price (USD)
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        USD/THB
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr
                        key={r.line}
                        className="border-border border-b align-top"
                      >
                        <td className="text-muted px-2 py-1.5">{r.line}</td>
                        <td className="px-2 py-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status]}`}
                          >
                            {r.status}
                          </span>
                          {r.reason && (
                            <p className="text-loss mt-1 text-xs">{r.reason}</p>
                          )}
                        </td>
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          {r.tx?.date}
                        </td>
                        <td className="px-2 py-1.5">{r.tx?.type}</td>
                        <td className="px-2 py-1.5 font-semibold">
                          {r.tx?.symbol}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {r.tx && fmt(r.tx.quantity, 7)}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {r.tx && fmt(r.tx.priceUsd, 2)}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {r.tx && fmt(r.tx.usdThb, 4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}
            </table>
          </div>
        </>
      )}

      {result && (
        <div
          role="status"
          className="border-border bg-card rounded-lg border p-4 text-sm"
        >
          {result.ok ? (
            <>
              <p className="font-medium">
                {noun === "securities"
                  ? `Updated ${result.securities} securities.`
                  : `Imported ${result.inserted} transactions, skipped ${result.skipped}.`}
              </p>
              <Link
                href={`/portfolios/${portfolioId}`}
                className="text-accent mt-2 inline-block hover:underline"
              >
                Go to dashboard →
              </Link>
            </>
          ) : (
            <p className="text-loss">{result.error}</p>
          )}
        </div>
      )}
    </section>
  );
}
