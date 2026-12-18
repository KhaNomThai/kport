"use server";

import { revalidatePath } from "next/cache";
import { validateTransactions } from "@/lib/calc";
import {
  deleteTransactions,
  insertImported,
  listSecurities,
  listTransactions,
  upsertSecurities,
} from "@/lib/data/transactions";
import { setManualPrice } from "@/lib/data/prices";
import { type CsvFormat, parseImportCsv } from "@/lib/import/parse";
import { type PreviewRow, buildPreview } from "@/lib/import/preview";
import { createClient } from "@/lib/supabase/server";
import type { Security } from "@/types/portfolio";

export type ImportPreview =
  | { ok: true; format: Exclude<CsvFormat, "tickers">; rows: PreviewRow[] }
  | { ok: true; format: "tickers"; securities: Security[] }
  | { ok: false; error: string };

export type ImportResult =
  | { ok: true; inserted: number; skipped: number; securities: number }
  | { ok: false; error: string };

const MAX_BYTES = 1_000_000; // a few thousand trades; Server Action bodies cap at 1 MB anyway

/**
 * Both actions take the raw CSV text and re-parse it on the server: the
 * preview shown in the browser is never trusted for what gets inserted.
 */
async function load(text: string) {
  if (text.length > MAX_BYTES) throw new Error("File is too large (max 1 MB).");
  const db = await createClient();
  const parsed = parseImportCsv(text);
  if (parsed.format === null) throw new Error(parsed.error);
  return { db, parsed, ledger: await listTransactions(db) };
}

const message = (e: unknown) =>
  e instanceof Error ? e.message : "Import failed.";

export async function previewImport(text: string): Promise<ImportPreview> {
  try {
    const { parsed, ledger } = await load(text);
    if (parsed.format === "tickers") return { ok: true, ...parsed };
    return {
      ok: true,
      format: parsed.format,
      rows: buildPreview(parsed.rows, ledger),
    };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

export async function commitImport(text: string): Promise<ImportResult> {
  try {
    const { db, parsed, ledger } = await load(text);

    if (parsed.format === "tickers") {
      // Keep a name the user already has; "What it is" only fills a missing one.
      const names = new Map(
        (await listSecurities(db)).map((s) => [s.symbol, s.name]),
      );
      await upsertSecurities(
        db,
        parsed.securities.map((s) => ({
          ...s,
          name: names.get(s.symbol) || s.name,
        })),
      );
      revalidatePath("/transactions");
      revalidatePath("/dashboard");
      return {
        ok: true,
        inserted: 0,
        skipped: 0,
        securities: parsed.securities.length,
      };
    }

    const preview = buildPreview(parsed.rows, ledger);
    const fresh = preview.filter((p) => p.status === "new");
    const ids = await insertImported(
      db,
      fresh.map((p) => ({ ...p.tx!, importHash: p.hash! })),
    );

    // Safety net: if the ledger changed between preview and insert, undo this batch.
    if (validateTransactions(await listTransactions(db)).length > 0) {
      await deleteTransactions(db, ids);
      return {
        ok: false,
        error: "Import would make the ledger invalid; nothing was imported.",
      };
    }

    // New symbols get a basic record; existing ones keep the user's sector/type.
    const bySymbol = new Map<string, Security>();
    for (const p of fresh) {
      const t = p.tx!;
      bySymbol.set(t.symbol, {
        symbol: t.symbol,
        name: t.name,
        assetType: /\bETF\b/i.test(t.name) ? "ETF" : "Stock",
        sector: "Unknown",
        exchange: t.exchange,
      });
    }
    await upsertSecurities(db, [...bySymbol.values()], { keepExisting: true });

    // A backup restores its own security details and price overrides as saved.
    // shortcut: backup portfolios are ignored (one portfolio per user); restore them once multi-portfolio exists.
    if (parsed.format === "backup") {
      await upsertSecurities(db, parsed.securities);
      for (const m of parsed.manualPrices) await setManualPrice(db, m);
    }

    revalidatePath("/transactions");
    revalidatePath("/dashboard");
    return {
      ok: true,
      inserted: ids.length,
      skipped: preview.length - ids.length,
      securities:
        parsed.format === "backup" ? parsed.securities.length : bySymbol.size,
    };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}
