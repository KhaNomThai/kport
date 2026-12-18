import "server-only";
import type { ManualPrice } from "@/lib/prices/resolve";
import type { createClient } from "@/lib/supabase/server";
import type { Quote } from "@/types/portfolio";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Market quotes from the shared cache (any signed-in user may read it). */
export async function listQuotes(db: Db, symbols: string[]): Promise<Quote[]> {
  if (symbols.length === 0) return [];
  const { data, error } = await db
    .from("quotes")
    .select("*")
    .in("symbol", symbols);
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    symbol: r.symbol,
    price: Number(r.price),
    prevClose: Number(r.prev_close ?? r.price),
    fetchedAt: r.fetched_at,
  }));
}

/** This user's manual overrides (RLS scopes them). */
export async function listManualPrices(db: Db): Promise<ManualPrice[]> {
  const { data, error } = await db.from("manual_prices").select("*");
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    symbol: r.symbol,
    price: Number(r.price),
    prevClose: r.prev_close === null ? null : Number(r.prev_close),
    updatedAt: r.updated_at,
  }));
}

export async function getUsdThbRate(
  db: Db,
): Promise<{ rate: number; fetchedAt: string } | null> {
  const { data } = await db
    .from("fx_rates")
    .select("rate, fetched_at")
    .eq("pair", "USDTHB")
    .maybeSingle();
  return data ? { rate: Number(data.rate), fetchedAt: data.fetched_at } : null;
}

export async function setManualPrice(
  db: Db,
  m: Omit<ManualPrice, "updatedAt">,
) {
  const { error } = await db
    .from("manual_prices")
    .upsert(
      { symbol: m.symbol, price: m.price, prev_close: m.prevClose },
      { onConflict: "user_id,symbol" },
    );
  if (error) throw new Error(error.message);
}

export async function clearManualPrice(db: Db, symbol: string) {
  const { error } = await db
    .from("manual_prices")
    .delete()
    .eq("symbol", symbol);
  if (error) throw new Error(error.message);
}
