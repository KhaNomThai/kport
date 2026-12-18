"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type PortfolioActionState = { error?: string };

const Name = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(40, "Name must be at most 40 characters.");
const Id = z.uuid();

// unique (user_id, name) in the schema; Postgres reports it as 23505.
// Anything else is logged; the browser gets a plain message.
function nameError(e: { code?: string; message: string }) {
  if (e.code === "23505") return "You already have a portfolio with that name.";
  console.error("portfolio save failed", e);
  return "Could not save the portfolio. Try again.";
}

export async function createPortfolio(
  _prev: PortfolioActionState,
  form: FormData,
): Promise<PortfolioActionState> {
  const name = Name.safeParse(form.get("name"));
  if (!name.success) return { error: name.error.issues[0]?.message };

  const db = await createClient();
  // user_id defaults to auth.uid(); RLS rejects a signed-out caller.
  const { data, error } = await db
    .from("portfolios")
    .insert({ name: name.data })
    .select("id")
    .single();
  if (error) return { error: nameError(error) };

  revalidatePath("/portfolios", "layout");
  redirect(`/portfolios/${data.id}`);
}

export async function renamePortfolio(
  _prev: PortfolioActionState,
  form: FormData,
): Promise<PortfolioActionState> {
  const id = Id.safeParse(form.get("id"));
  const name = Name.safeParse(form.get("name"));
  if (!id.success) return { error: "Unknown portfolio." };
  if (!name.success) return { error: name.error.issues[0]?.message };

  const db = await createClient();
  const { error } = await db
    .from("portfolios")
    .update({ name: name.data })
    .eq("id", id.data);
  if (error) return { error: nameError(error) };

  revalidatePath("/portfolios", "layout");
  return {};
}

/** Deletes the portfolio AND its transactions (on delete cascade), so the name must be typed to confirm. */
export async function deletePortfolio(
  _prev: PortfolioActionState,
  form: FormData,
): Promise<PortfolioActionState> {
  const id = Id.safeParse(form.get("id"));
  if (!id.success) return { error: "Unknown portfolio." };

  const db = await createClient();
  const { data: portfolio } = await db
    .from("portfolios")
    .select("name")
    .eq("id", id.data)
    .maybeSingle();
  if (!portfolio) return { error: "Unknown portfolio." };
  if (String(form.get("confirm") ?? "").trim() !== portfolio.name)
    return { error: `Type "${portfolio.name}" to confirm.` };

  const { error } = await db.from("portfolios").delete().eq("id", id.data);
  if (error) {
    console.error("deletePortfolio failed", error);
    return { error: "Could not delete the portfolio. Try again." };
  }

  revalidatePath("/portfolios", "layout");
  redirect("/portfolios");
}
