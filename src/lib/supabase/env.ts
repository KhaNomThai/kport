/**
 * Supabase connection settings. Read lazily (inside functions, at request time)
 * so `next build` succeeds with empty env vars, e.g. in CI; a missing value
 * fails loudly on the first real request instead.
 */
export function supabaseEnv() {
  // Must be written out literally: Next.js inlines NEXT_PUBLIC_* only for
  // `process.env.NAME` expressions, not dynamic lookups.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example)",
    );
  }
  return { url, key };
}
