import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/types/database";
import { supabaseEnv } from "./env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * It acts as the signed-in user (session from cookies), so RLS applies.
 * Create one per request; never share it between requests.
 */
export async function createClient() {
  // The client reads the clock (token expiry). Waiting for a real request keeps
  // that out of prerendering, which Cache Components would reject.
  await connection();
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components can't set cookies. Safe to ignore: src/proxy.ts
          // refreshes the session on every request anyway.
        }
      },
    },
  });
}
