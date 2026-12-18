import { type NextRequest, NextResponse } from "next/server";
import { getQuote, securityInfo } from "@/lib/prices/market";
import { TransactionInput } from "@/lib/transactions/schema";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/security?symbol=NVDA → name/type/sector/exchange and the latest
 * price, to prefill the transaction form. Signed-in users only.
 */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  if (!data?.claims)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const symbol = TransactionInput.shape.symbol.safeParse(
    request.nextUrl.searchParams.get("symbol"),
  );
  if (!symbol.success)
    return NextResponse.json({ error: "Invalid symbol" }, { status: 400 });

  try {
    const [security, quote] = await Promise.all([
      securityInfo(symbol.data),
      getQuote(symbol.data).catch(() => null),
    ]);
    return NextResponse.json({ security, price: quote?.price ?? null });
  } catch (e) {
    console.error("security lookup failed", e);
    return NextResponse.json({ error: "Lookup failed" }, { status: 502 });
  }
}
