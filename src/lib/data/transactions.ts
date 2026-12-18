import "server-only";
import { selectAll } from "@/lib/data/paging";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";
import type {
  AssetType,
  Security,
  Transaction,
  TransactionType,
} from "@/types/portfolio";

/**
 * Data access for the ledger. Every query runs as the signed-in user, so RLS
 * (user_id = auth.uid()) scopes it: no user_id filters needed here.
 * Postgres numeric may come back as a string, hence Number() on the way in.
 */

type Db = Awaited<ReturnType<typeof createClient>>;
type TxWrite = Omit<Transaction, "id">;

export function toTransaction(r: Tables<"transactions">): Transaction {
  return {
    id: r.id,
    date: r.trade_date,
    type: r.type as TransactionType,
    symbol: r.symbol,
    quantity: Number(r.quantity),
    priceUsd: Number(r.price_usd),
    feeUsd: Number(r.fee_usd),
    usdThb: Number(r.usd_thb),
    seq: r.seq,
  };
}

const toRow = (t: TxWrite) => ({
  trade_date: t.date,
  type: t.type,
  symbol: t.symbol,
  quantity: t.quantity,
  price_usd: t.priceUsd,
  fee_usd: t.feeUsd,
  usd_thb: t.usdThb,
});

function check<T>({
  data,
  error,
}: {
  data: T;
  error: { message: string } | null;
}): NonNullable<T> {
  if (error) throw new Error(error.message);
  // Without an error PostgREST always returns data (an empty list at worst).
  return data as NonNullable<T>;
}

/**
 * Ledgers keyed by portfolio id, each newest first, read in full however long
 * (see selectAll). Optionally only one portfolio or one symbol. Average cost
 * is per portfolio, so callers never mix two ledgers in one replay.
 */
export async function listLedgers(
  db: Db,
  filter: { portfolioId?: string; symbol?: string } = {},
): Promise<Map<string, Transaction[]>> {
  const rows = await selectAll((from, to) => {
    let query = db.from("transactions").select("*", { count: "exact" });
    if (filter.portfolioId)
      query = query.eq("portfolio_id", filter.portfolioId);
    if (filter.symbol) query = query.eq("symbol", filter.symbol);
    return query
      .order("trade_date", { ascending: false })
      .order("seq", { ascending: false })
      .order("id") // unique, so the pages never overlap or skip a row
      .range(from, to);
  });
  const ledgers = new Map<string, Transaction[]>();
  for (const r of rows) {
    const ledger = ledgers.get(r.portfolio_id) ?? [];
    ledger.push(toTransaction(r));
    ledgers.set(r.portfolio_id, ledger);
  }
  return ledgers;
}

/** One portfolio's ledger, newest first. */
export async function listTransactions(
  db: Db,
  portfolioId: string,
): Promise<Transaction[]> {
  return (await listLedgers(db, { portfolioId })).get(portfolioId) ?? [];
}

// Writes need no ownership check here: the composite FK (portfolio_id, user_id)
// with user_id = auth.uid() rejects a row aimed at someone else's portfolio.
export async function createTransaction(
  db: Db,
  portfolioId: string,
  t: TxWrite,
): Promise<void> {
  check(
    await db
      .from("transactions")
      .insert({ ...toRow(t), portfolio_id: portfolioId }),
  );
}

export async function updateTransaction(
  db: Db,
  id: string,
  t: TxWrite,
): Promise<void> {
  check(await db.from("transactions").update(toRow(t)).eq("id", id));
}

export async function deleteTransaction(db: Db, id: string): Promise<void> {
  check(await db.from("transactions").delete().eq("id", id));
}

export async function listSecurities(db: Db): Promise<Security[]> {
  const rows = check(await db.from("securities").select("*").order("symbol"));
  return rows.map((r) => ({
    symbol: r.symbol,
    name: r.name,
    assetType: r.asset_type as AssetType,
    sector: r.sector,
    exchange: r.exchange,
  }));
}

export async function upsertSecurity(db: Db, s: Security): Promise<void> {
  await upsertSecurities(db, [s]);
}

/** keepExisting: insert only symbols not saved yet (don't overwrite the user's sectors). */
export async function upsertSecurities(
  db: Db,
  list: Security[],
  { keepExisting = false } = {},
): Promise<void> {
  if (list.length === 0) return;
  check(
    await db.from("securities").upsert(
      list.map((s) => ({
        symbol: s.symbol,
        name: s.name,
        asset_type: s.assetType,
        sector: s.sector,
        exchange: s.exchange,
      })),
      { onConflict: "user_id,symbol", ignoreDuplicates: keepExisting },
    ),
  );
}

/**
 * Batch insert of imported rows. unique (portfolio_id, import_hash) makes a
 * repeat (or a double-click) a no-op. Returns the ids actually inserted.
 */
export async function insertImported(
  db: Db,
  portfolio_id: string,
  rows: (TxWrite & { importHash: string })[],
): Promise<string[]> {
  if (rows.length === 0) return [];
  const inserted = check(
    await db
      .from("transactions")
      .upsert(
        rows.map((r) => ({
          ...toRow(r),
          portfolio_id,
          import_hash: r.importHash,
        })),
        { onConflict: "portfolio_id,import_hash", ignoreDuplicates: true },
      )
      .select("id"),
  );
  return inserted.map((r) => r.id);
}

export async function deleteTransactions(db: Db, ids: string[]): Promise<void> {
  if (ids.length > 0)
    check(await db.from("transactions").delete().in("id", ids));
}

/** Latest cached USD/THB (Step 8 fills fx_rates); falls back to the newest trade's rate. */
export async function latestUsdThb(
  db: Db,
  ledger: Transaction[],
): Promise<number | null> {
  const { data } = await db
    .from("fx_rates")
    .select("rate")
    .eq("pair", "USDTHB")
    .maybeSingle();
  return data ? Number(data.rate) : (ledger[0]?.usdThb ?? null);
}
