"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clearManualPrice, setManualPrice } from "@/lib/data/prices";
import { createClient } from "@/lib/supabase/server";
import { Ticker, amount, formToObject } from "@/lib/transactions/schema";

export type PriceActionResult = { ok: true } | { ok: false; error: string };

// Same rules as the transaction form: manual_prices.price is numeric(20,6).
const ManualPriceInput = z.object({
  symbol: Ticker,
  price: amount(6, 1e9, "Price"),
  prevClose: amount(6, 1e9, "Previous close").optional(),
});

export async function saveManualPrice(
  _prev: PriceActionResult | null,
  form: FormData,
): Promise<PriceActionResult> {
  const parsed = ManualPriceInput.safeParse(formToObject(form));
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid input.",
    };
  try {
    const { symbol, price, prevClose } = parsed.data;
    await setManualPrice(await createClient(), {
      symbol,
      price,
      prevClose: prevClose ?? null,
    });
  } catch (e) {
    console.error("saveManualPrice failed", e);
    return { ok: false, error: "Could not save the price. Try again." };
  }
  revalidatePath("/portfolios", "layout");
  return { ok: true };
}

export async function removeManualPrice(
  symbol: string,
): Promise<PriceActionResult> {
  try {
    await clearManualPrice(await createClient(), symbol);
  } catch (e) {
    console.error("removeManualPrice failed", e);
    return { ok: false, error: "Could not clear the price. Try again." };
  }
  revalidatePath("/portfolios", "layout");
  return { ok: true };
}
