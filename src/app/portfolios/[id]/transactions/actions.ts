"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LedgerChangedError } from "@/lib/data/conflict";
import {
  listSecurities,
  upsertSecurity,
  withLedger,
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
const OK: ActionResult = { ok: true };
// Shown only after several rounds lost to another tab's saves.
const BUSY = "This portfolio changed while saving. Try again.";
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

  let result: ActionResult;
  try {
    result = await withLedger(db, portfolioId.data, async (ledger, write) => {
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

      await write({ rows: [{ id, ...input }] });
      return OK;
    });
  } catch (e) {
    // Database details stay in the server log, not in the browser.
    console.error("saveTransaction failed", e);
    return fail(
      e instanceof LedgerChangedError
        ? BUSY
        : "Could not save the transaction. Try again.",
    );
  }

  if (result.ok) revalidateLedgerPages();
  return result;
}

export async function deleteTransaction(
  portfolioId: string,
  id: string,
): Promise<ActionResult> {
  if (!PortfolioId.safeParse(portfolioId).success)
    return fail("Unknown portfolio.");
  const db = await createClient();
  let result: ActionResult;
  try {
    result = await withLedger(db, portfolioId, async (ledger, write) => {
      if (!ledger.some((t) => t.id === id))
        return fail("Transaction not found.");
      const problem = checkLedgerChange(ledger, { kind: "delete", id });
      if (problem) return fail(problem);
      await write({ deleteIds: [id] });
      return OK;
    });
  } catch (e) {
    console.error("deleteTransaction failed", e);
    return fail(
      e instanceof LedgerChangedError
        ? BUSY
        : "Could not delete the transaction. Try again.",
    );
  }
  if (result.ok) revalidateLedgerPages();
  return result;
}
