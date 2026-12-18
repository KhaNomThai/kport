import { z } from "zod";

/** Lowercase so "Kulac" and "kulac" are the same account. Matches the DB check. */
export const Username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_]{3,20}$/,
    "Username: 3–20 characters, letters, numbers or _ only.",
  );

// 72 bytes is bcrypt's limit: anything longer would be silently ignored.
export const Password = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be at most 72 characters.");

/**
 * Supabase Auth needs an email, so a username-only account gets a placeholder
 * on a domain we own (Supabase rejects example/test domains). Nothing is ever
 * sent to it: accounts are created already confirmed.
 */
const PLACEHOLDER_DOMAIN = "users.kport.kulac.dev";

export const placeholderEmail = (username: string) =>
  `${username}@${PLACEHOLDER_DOMAIN}`;

export const isPlaceholderEmail = (email: string | undefined) =>
  !email || email.endsWith(`@${PLACEHOLDER_DOMAIN}`);

/** The login box takes a username or, once one is linked, an email. */
export function parseIdentifier(
  raw: string,
):
  | { kind: "email"; email: string }
  | { kind: "username"; username: string }
  | null {
  const value = raw.trim();
  if (value.includes("@")) {
    const email = z.email().safeParse(value.toLowerCase());
    return email.success ? { kind: "email", email: email.data } : null;
  }
  const username = Username.safeParse(value);
  return username.success
    ? { kind: "username", username: username.data }
    : null;
}
