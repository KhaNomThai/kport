import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPriceSeries } from "@/lib/prices/market";
import { RANGES, seriesFor, sliceRange } from "@/lib/prices/twelvedata";
import { TransactionInput } from "@/lib/transactions/schema";
import { createClient } from "@/lib/supabase/server";

const Params = z.object({
  symbol: TransactionInput.shape.symbol,
  range: z.enum(RANGES),
});

/**
 * GET /api/chart?symbol=NVDA&range=1M → { points: [{ t, close }] }, oldest
 * first. Signed-in users only: it spends the shared Twelve Data quota.
 */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  if (!data?.claims)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = Params.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!params.success)
    return NextResponse.json(
      { error: "Invalid symbol or range" },
      { status: 400 },
    );
  const { symbol, range } = params.data;

  try {
    const series = await getPriceSeries(symbol, seriesFor(range));
    if (!series)
      return NextResponse.json(
        { error: "Price chart is not configured" },
        { status: 503 },
      );
    return NextResponse.json({ points: sliceRange(series, range) });
  } catch (e) {
    // By message, not instanceof: the error crossed the "use cache" boundary.
    if (e instanceof Error && /rate limit/i.test(e.message))
      return NextResponse.json({ error: e.message }, { status: 429 });
    console.error("price chart failed", e);
    return NextResponse.json(
      { error: "Chart data unavailable" },
      { status: 502 },
    );
  }
}
