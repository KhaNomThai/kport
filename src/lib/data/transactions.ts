import "server-only";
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

/** Newest first. */
export async function listTransactions(db: Db): Promise<Transaction[]> {
  const rows = check(
    await db
      .from("transactions")
      .select("*")
      .order("trade_date", { ascending: false })
      .order("created_at", { ascending: false }),
  );
  return rows.map(toTransaction);
}

/** shortcut: one portfolio per user (MyPort); take a portfolio id once multi-portfolio exists. */
async function defaultPortfolioId(db: Db): Promise<string> {
  const row = check(
    await db
      .from("portfolios")
      .select("id")
      .order("created_at")
      .limit(1)
      .single(),
  );
  return row.id;
}

export async function createTransaction(db: Db, t: TxWrite): Promise<void> {
  const portfolio_id = await defaultPortfolioId(db);
  check(await db.from("transactions").insert({ ...toRow(t), portfolio_id }));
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
 * Batch insert of imported rows. unique (user_id, import_hash) makes a repeat
 * (or a double-click) a no-op. Returns the ids actually inserted.
 */
export async function insertImported(
  db: Db,
  rows: (TxWrite & { importHash: string })[],
): Promise<string[]> {
  if (rows.length === 0) return [];
  const portfolio_id = await defaultPortfolioId(db);
  const inserted = check(
    await db
      .from("transactions")
      .upsert(
        rows.map((r) => ({
          ...toRow(r),
          portfolio_id,
          import_hash: r.importHash,
        })),
        { onConflict: "user_id,import_hash", ignoreDuplicates: true },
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
