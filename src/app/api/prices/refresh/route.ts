import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { computePositions } from "@/lib/calc";
import { listTransactions, toTransaction } from "@/lib/data/transactions";
import { refreshPrices } from "@/lib/prices/refresh";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Transaction } from "@/types/portfolio";

/**
 * Refreshes the shared quotes/FX cache.
 * - POST from a signed-in user: only the symbols that user holds.
 * - GET or POST with `Authorization: Bearer $CRON_SECRET`: every held symbol
 *   of every user. Vercel Cron calls GET with exactly that header.
 */

const held = (txs: Transaction[]) =>
  computePositions(txs)
    .positions.filter((p) => p.shares > 0)
    .map((p) => p.symbol);

function isCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // no secret configured → cron access disabled
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  // Constant-time compare so response timing can't leak the secret.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function allHeldSymbols(): Promise<string[]> {
  const { data, error } = await createAdminClient()
    .from("transactions")
    .select("*");
  if (error) throw new Error(error.message);
  const byUser = Map.groupBy(data, (r) => r.user_id);
  return [
    ...new Set(
      [...byUser.values()].flatMap((rows) => held(rows.map(toTransaction))),
    ),
  ];
}

async function run(symbols: () => Promise<string[]>) {
  try {
    return NextResponse.json(await refreshPrices(await symbols()));
  } catch (e) {
    console.error("price refresh failed", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Refresh failed" },
      { status: 500 },
    );
  }
}

const unauthorized = () =>
  NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export async function GET(request: NextRequest) {
  return isCron(request) ? run(allHeldSymbols) : unauthorized();
}

export async function POST(request: NextRequest) {
  if (isCron(request)) return run(allHeldSymbols);
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  if (!data?.claims) return unauthorized();
  return run(async () => held(await listTransactions(db)));
}
