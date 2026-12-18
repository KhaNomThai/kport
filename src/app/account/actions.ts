"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LinkEmailState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

/**
 * Links a real email (or swaps the linked one). Supabase emails a confirm link
 * to the new address; the change applies when it lands on /auth/callback.
 * After that the user can sign in with the email as well as the username.
 */
export async function linkEmail(
  _prev: LinkEmailState,
  form: FormData,
): Promise<LinkEmailState> {
  const email = z.email().safeParse(String(form.get("email") ?? "").trim());
  if (!email.success)
    return { status: "error", message: "Enter a valid email address." };

  // Same origin the user is on; must be in Supabase's Redirect URLs allow-list.
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser(
    { email: email.data },
    { emailRedirectTo: `${origin}/auth/callback` },
  );
  if (error) return { status: "error", message: error.message };
  return {
    status: "sent",
    message: `Check ${email.data} and click the link to confirm.`,
  };
}
