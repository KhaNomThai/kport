"use server";

import { createClient as createBareClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { z } from "zod";
import { TOO_MANY_ATTEMPTS, allowAttempt } from "@/lib/auth/rate-limit";
import { supabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type LinkEmailState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

/**
 * Checks the signed-in user's password with a cookie-less client, so the
 * check can't replace the browser's session, then signs that extra session
 * out again so it doesn't linger.
 */
async function passwordMatches(email: string, password: string) {
  const { url, key } = supabaseEnv();
  const probe = createBareClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) return error;
  await probe.auth.signOut({ scope: "local" });
  return null;
}

/**
 * Links a real email (or swaps the linked one). Asks for the current password
 * first: the linked email becomes a way to sign in, so someone holding only a
 * stolen session (an unlocked laptop) must not be able to attach their own. Supabase emails a confirm link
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

  const password = String(form.get("password") ?? "");
  if (!password)
    return { status: "error", message: "Enter your current password." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email)
    return { status: "error", message: "Sign in again, then retry." };
  // A password check like sign-in, so it shares sign-in's limit.
  if (!(await allowAttempt("sign-in")))
    return { status: "error", message: TOO_MANY_ATTEMPTS };
  const wrong = await passwordMatches(data.user.email, password);
  if (wrong)
    return {
      status: "error",
      message: wrong.status === 429 ? wrong.message : "Wrong password.",
    };

  // Same origin the user is on; must be in Supabase's Redirect URLs allow-list.
  const origin = (await headers()).get("origin");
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
