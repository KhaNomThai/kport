import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getQuote, searchSymbols } from "@/lib/prices/market";
import { createClient } from "@/lib/supabase/server";

const Query = z.string().trim().min(1).max(40);
/** Only the first few get a price: each quote is one Finnhub call. */
const WITH_PRICE = 5;
const MAX_RESULTS = 10;

/**
 * GET /api/search?q=nvda → US stocks/ETFs, the first few with price and
 * change. Signed-in users only: it spends the shared Finnhub quota.
 */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  if (!data?.claims)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = Query.safeParse(request.nextUrl.searchParams.get("q"));
  if (!q.success) return NextResponse.json({ results: [] });

  try {
    const hits = (await searchSymbols(q.data)).slice(0, MAX_RESULTS);
    const results = await Promise.all(
      hits.map(async (h, i) => {
        if (i >= WITH_PRICE) return h;
        // A failed quote (429 included) just leaves the row without a price.
        const quote = await getQuote(h.symbol).catch(() => null);
        return quote
          ? { ...h, price: quote.price, prevClose: quote.prevClose }
          : h;
      }),
    );
    return NextResponse.json({ results });
  } catch (e) {
    console.error("symbol search failed", e);
    return NextResponse.json({ error: "Search failed" }, { status: 502 });
  }
}
