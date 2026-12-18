import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing page for the "confirm your new email" link sent from /account. The
 * link carries a one-time `code` (PKCE); exchanging it applies the email change.
 * PKCE ties the code to a cookie, so it only works in the browser that asked.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : { error: true };

  // Fixed destination on purpose: echoing a `next` param would be an open redirect.
  const status = error ? "link-failed" : "email-confirmed";
  return NextResponse.redirect(`${origin}/account?status=${status}`);
}
