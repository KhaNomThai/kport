import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Attempts allowed per visitor IP. "sign-in" covers every password check:
 * the login form and the /account re-check before linking an email.
 */
const LIMITS = {
  "sign-in": { max: 10, windowSeconds: 5 * 60 },
  "sign-up": { max: 5, windowSeconds: 60 * 60 },
} as const;

export const TOO_MANY_ATTEMPTS =
  "Too many attempts. Wait a few minutes and try again.";

/**
 * The visitor's IP. Vercel sets x-forwarded-for itself and drops any value
 * the client sent, so it can be trusted there; locally it is missing and
 * every request shares one "unknown" bucket.
 */
async function visitorIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown"
  );
}

/**
 * Counts one attempt (see the hit_rate_limit migration) and says whether
 * the visitor is still within the limit. If the check itself fails, e.g.
 * the migration isn't applied yet, it allows the attempt: a broken limiter
 * must not lock every user out.
 */
export async function allowAttempt(
  action: keyof typeof LIMITS,
): Promise<boolean> {
  const { max, windowSeconds } = LIMITS[action];
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
    p_key: `${action}:${await visitorIp()}`,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit check failed", error);
    return true;
  }
  return data === true;
}
