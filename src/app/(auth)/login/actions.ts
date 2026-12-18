"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  parseIdentifier,
  Password,
  placeholderEmail,
  Username,
} from "@/lib/auth/username";
import { TOO_MANY_ATTEMPTS, allowAttempt } from "@/lib/auth/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string };

// One message for every bad-credentials case, so the form doesn't reveal
// whether a username exists.
const BAD_LOGIN = { error: "Wrong username/email or password." };

/** username → the email Supabase Auth knows this user by (placeholder or linked). */
async function emailForUsername(username: string) {
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("user_id")
    .eq("username", username)
    .maybeSingle();
  if (!profile) return null;
  const { data } = await admin.auth.admin.getUserById(profile.user_id);
  return data.user?.email ?? null;
}

export async function signIn(
  _prev: AuthState,
  form: FormData,
): Promise<AuthState> {
  const id = parseIdentifier(String(form.get("identifier") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!id || !password) return BAD_LOGIN;
  // Before the username lookup, so guessing usernames is throttled too.
  if (!(await allowAttempt("sign-in"))) return { error: TOO_MANY_ATTEMPTS };

  const email =
    id.kind === "email" ? id.email : await emailForUsername(id.username);
  if (!email) return BAD_LOGIN;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return error.status === 429 ? { error: error.message } : BAD_LOGIN;

  redirect("/portfolios");
}

const SignUp = z.object({ username: Username, password: Password });

export async function signUp(
  _prev: AuthState,
  form: FormData,
): Promise<AuthState> {
  const parsed = SignUp.safeParse({
    username: form.get("username"),
    password: form.get("password"),
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const { username, password } = parsed.data;
  if (form.get("confirm") !== password)
    return { error: "Passwords don't match." };
  // The admin API has no rate limit of its own: this stops bulk sign-ups.
  if (!(await allowAttempt("sign-up"))) return { error: TOO_MANY_ATTEMPTS };

  // Admin create: the account starts confirmed, so Supabase never tries to
  // email the placeholder address. The DB trigger adds the profile row.
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email: placeholderEmail(username),
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error) {
    // email_exists: placeholder taken. Database error: the trigger hit the
    // unique username (its owner since linked a real email).
    const taken =
      error.code === "email_exists" || error.message.includes("Database error");
    return { error: taken ? "That username is taken." : error.message };
  }

  const supabase = await createClient();
  const { error: loginError } = await supabase.auth.signInWithPassword({
    email: placeholderEmail(username),
    password,
  });
  if (loginError) return { error: loginError.message };

  // RLS scopes this to the new user; user_id defaults to auth.uid().
  await supabase.from("portfolios").insert({ name: "MyPort" });

  redirect("/portfolios");
}
