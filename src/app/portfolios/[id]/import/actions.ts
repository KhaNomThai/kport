"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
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
/** A problem with the user's file or request: its message is shown as is. */
class ImportError extends Error {}

async function load(portfolioId: string, text: string) {
  if (!z.uuid().safeParse(portfolioId).success)
    throw new ImportError("Unknown portfolio.");
  if (text.length > MAX_BYTES)
    throw new ImportError("File is too large (max 1 MB).");
  const db = await createClient();
  const parsed = parseImportCsv(text);
  if (parsed.format === null) throw new ImportError(parsed.error);
  return { db, parsed, ledger: await listTransactions(db, portfolioId) };
}

const revalidateLedgerPages = () => revalidatePath("/portfolios", "layout");

/** Our own messages as is; database details stay in the server log. */
function message(e: unknown) {
  if (e instanceof ImportError) return e.message;
  console.error("import failed", e);
  return "Import failed. Try again.";
}

export async function previewImport(
  portfolioId: string,
  text: string,
): Promise<ImportPreview> {
  try {
    const { parsed, ledger } = await load(portfolioId, text);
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

/** Imports into one portfolio; a JSON backup restores into whichever portfolio it is imported into. */
export async function commitImport(
  portfolioId: string,
  text: string,
): Promise<ImportResult> {
  try {
    const { db, parsed, ledger } = await load(portfolioId, text);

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
      revalidateLedgerPages();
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
      portfolioId,
      fresh.map((p) => ({ ...p.tx!, importHash: p.hash! })),
    );

    // Safety net: if the ledger changed between preview and insert, undo this
    // batch. Only errors the import added count: an already-broken row shows
    // on the Transactions page and shouldn't block every import.
    const broken = new Set(
      validateTransactions(ledger).map((e) => e.transactionId),
    );
    const after = validateTransactions(await listTransactions(db, portfolioId));
    if (after.some((e) => !broken.has(e.transactionId))) {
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
    if (parsed.format === "backup") {
      await upsertSecurities(db, parsed.securities);
      for (const m of parsed.manualPrices) await setManualPrice(db, m);
    }

    revalidateLedgerPages();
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
