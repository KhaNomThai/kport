"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  createTransaction,
  deleteTransaction as deleteRow,
  listSecurities,
  listTransactions,
  updateTransaction,
  upsertSecurity,
} from "@/lib/data/transactions";
import { createClient } from "@/lib/supabase/server";
import {
  type LedgerChange,
  checkLedgerChange,
} from "@/lib/transactions/ledger";
import {
  SecurityInput,
  TransactionInput,
  formToObject,
} from "@/lib/transactions/schema";

export type ActionResult = { ok: true } | { ok: false; error: string };

// Every page under /portfolios shows numbers from a ledger.
const revalidateLedgerPages = () => revalidatePath("/portfolios", "layout");

const PortfolioId = z.uuid();

const fail = (error: string): ActionResult => ({ ok: false, error });
const firstIssue = (e: { issues: { message: string }[] }) =>
  e.issues[0]?.message ?? "Invalid input.";

/**
 * Create (no id) or update (id) a transaction. The browser already validated,
 * but this is the real gate: a Server Action is a public POST endpoint.
 */
export async function saveTransaction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const fields = formToObject(form);
  const parsed = TransactionInput.safeParse(fields);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const input = parsed.data;
  const id = fields.id;
  const portfolioId = PortfolioId.safeParse(fields.portfolioId);
  if (!portfolioId.success) return fail("Unknown portfolio.");

  const db = await createClient();
  const { data: claims } = await db.auth.getClaims();
  if (!claims) return fail("Your session has expired. Sign in again.");

  try {
    // shortcut: read-check-write isn't atomic, so two tabs saving at once could
    // slip an oversell past; move the check into a Postgres function if that matters.
    const ledger = await listTransactions(db, portfolioId.data);
    const existing = id ? ledger.find((t) => t.id === id) : undefined;
    if (id && !existing) return fail("Transaction not found.");
    const change: LedgerChange = {
      kind: "upsert",
      // An edit keeps its place in the day (seq); a new row goes last.
      tx: { id: id ?? "new", seq: existing?.seq, ...input },
    };
    const problem = checkLedgerChange(ledger, change);
    if (problem) return fail(problem);

    // New symbol: the form sent the security fields too.
    if (fields.assetType) {
      const known = (await listSecurities(db)).some(
        (s) => s.symbol === input.symbol,
      );
      if (!known) {
        const sec = SecurityInput.safeParse(fields);
        if (!sec.success) return fail(firstIssue(sec.error));
        await upsertSecurity(db, { symbol: input.symbol, ...sec.data });
      }
    }

    if (id) await updateTransaction(db, id, input);
    else await createTransaction(db, portfolioId.data, input);
  } catch (e) {
    // Database details stay in the server log, not in the browser.
    console.error("saveTransaction failed", e);
    return fail("Could not save the transaction. Try again.");
  }

  revalidateLedgerPages();
  return { ok: true };
}

export async function deleteTransaction(
  portfolioId: string,
  id: string,
): Promise<ActionResult> {
  if (!PortfolioId.safeParse(portfolioId).success)
    return fail("Unknown portfolio.");
  const db = await createClient();
  try {
    const ledger = await listTransactions(db, portfolioId);
    if (!ledger.some((t) => t.id === id)) return fail("Transaction not found.");
    const problem = checkLedgerChange(ledger, { kind: "delete", id });
    if (problem) return fail(problem);
    await deleteRow(db, id);
  } catch (e) {
    console.error("deleteTransaction failed", e);
    return fail("Could not delete the transaction. Try again.");
  }
  revalidateLedgerPages();
  return { ok: true };
}
