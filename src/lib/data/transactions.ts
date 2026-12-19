import "server-only";
import { LedgerChangedError, retryOnLedgerChange } from "@/lib/data/conflict";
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

type LedgerRow = TxWrite & { id?: string; importHash?: string };

/** One atomic change: rows with an id are updated, rows without one inserted. */
export interface LedgerWrite {
  rows?: LedgerRow[];
  deleteIds?: string[];
}

/**
 * Read → check → write on one portfolio's ledger without racing another tab.
 * `round` gets the ledger and a `write` that the database applies only if no
 * other write landed since that read (write_ledger compares ledger_version);
 * if one did, the whole round runs again on the fresh ledger.
 * Writes need no ownership check here: RLS hides other users' portfolios,
 * and the composite FK (portfolio_id, user_id) rejects rows aimed at them.
 */
export async function withLedger<T>(
  db: Db,
  portfolioId: string,
  round: (
    ledger: Transaction[],
    write: (change: LedgerWrite) => Promise<number>,
  ) => Promise<T>,
): Promise<T> {
  return retryOnLedgerChange(async () => {
    // Version before ledger: a write landing between the two reads then fails
    // the version check (safe) instead of passing with a stale ledger.
    const { data: portfolio, error } = await db
      .from("portfolios")
      .select("ledger_version")
      .eq("id", portfolioId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!portfolio) throw new Error(`Portfolio ${portfolioId} not found`);
    const ledger = await listTransactions(db, portfolioId);
    return round(ledger, (change) =>
      writeLedger(db, portfolioId, portfolio.ledger_version, change),
    );
  });
}

/** Applies a change in one transaction; returns how many rows were inserted. */
async function writeLedger(
  db: Db,
  portfolioId: string,
  version: number,
  { rows = [], deleteIds = [] }: LedgerWrite,
): Promise<number> {
  const { data, error } = await db.rpc("write_ledger", {
    p_portfolio_id: portfolioId,
    p_version: version,
    // JSON drops undefined, so a row without id (or import hash) sends none.
    p_rows: rows.map((r) => ({
      id: r.id,
      ...toRow(r),
      import_hash: r.importHash,
    })),
    p_delete_ids: deleteIds,
  });
  if (error?.code === "40001") throw new LedgerChangedError(error.message);
  return check({ data, error });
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
