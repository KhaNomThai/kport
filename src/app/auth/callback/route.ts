import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Magic-link landing page. The link carries a one-time `code`; exchanging it
 * (PKCE) creates the session cookies. Then make sure the user has a portfolio.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  if (!code) return NextResponse.redirect(`${origin}/login?error=missing_code`);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=invalid_link`);

  // First sign-in: create the default portfolio. RLS scopes the select to this
  // user, and user_id defaults to auth.uid() on insert.
  const { count } = await supabase
    .from("portfolios")
    .select("id", { count: "exact", head: true });
  if (count === 0) {
    // unique (user_id, name) makes a double-click race harmless: ignore the duplicate.
    await supabase
      .from("portfolios")
      .upsert(
        { name: "MyPort" },
        { onConflict: "user_id,name", ignoreDuplicates: true },
      );
  }

  // Fixed destination on purpose: echoing a `next` param would be an open redirect.
  return NextResponse.redirect(`${origin}/dashboard`);
}
