"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

const Email = z.email();

/** Sends a magic link. Clicking it lands on /auth/callback, which starts the session. */
export async function sendMagicLink(
  _prev: LoginState,
  form: FormData,
): Promise<LoginState> {
  const email = Email.safeParse(String(form.get("email") ?? "").trim());
  if (!email.success)
    return { status: "error", message: "Enter a valid email address." };

  // Same origin the user is on (localhost in dev, kport.kulac.dev in prod).
  // Supabase only accepts it if it's in the project's Redirect URLs allow-list.
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  if (error) return { status: "error", message: error.message };
  return { status: "sent", message: `Check ${email.data} for a sign-in link.` };
}
