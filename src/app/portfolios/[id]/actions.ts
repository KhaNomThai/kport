"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clearManualPrice, setManualPrice } from "@/lib/data/prices";
import { createClient } from "@/lib/supabase/server";
import { formToObject } from "@/lib/transactions/schema";

export type PriceActionResult = { ok: true } | { ok: false; error: string };

const ManualPriceInput = z.object({
  symbol: z.string().trim().toUpperCase().min(1),
  price: z.coerce.number().positive("Price must be greater than 0"),
  prevClose: z.coerce
    .number()
    .positive("Previous close must be greater than 0")
    .optional(),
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
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not save.",
    };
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
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not clear.",
    };
  }
  revalidatePath("/portfolios", "layout");
  return { ok: true };
}
