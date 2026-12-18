import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseEnv } from "./env";

/**
 * Secret-key client: BYPASSES RLS. Only for server jobs that aren't acting as
 * a user (writing the shared quotes/fx cache, the daily cron). Never import it
 * from a Client Component; "server-only" turns that mistake into a build error.
 */
export function createAdminClient() {
  const { url } = supabaseEnv();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Missing SUPABASE_SECRET_KEY (see .env.example)");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
