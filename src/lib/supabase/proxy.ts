import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { supabaseEnv } from "./env";

/** Pages that need a signed-in user. Everything else (/, /login, /signup, /auth/*) is public. */
const PROTECTED = ["/dashboard", "/transactions", "/import", "/account"];

const isProtected = (path: string) =>
  PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Runs before every matched request: refreshes the auth session (rotating
 * cookies when the access token expires) and redirects signed-out visitors.
 * Adapted from Supabase's official Next.js example.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // Write refreshed cookies to the request (for Server Components in this
        // request) AND to the response (so the browser stores them).
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Keep this right after createServerClient. getClaims() verifies the JWT
  // signature (getSession() would trust whatever the cookie says).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  if (!signedIn && isProtected(path)) {
    return redirectKeepingCookies(request, response, "/login");
  }
  if (signedIn && (path === "/login" || path === "/signup")) {
    return redirectKeepingCookies(request, response, "/dashboard");
  }
  return response;
}

// A redirect is a new response object: copy the refreshed session cookies onto
// it, or the browser and server sessions drift apart and the user gets logged out.
function redirectKeepingCookies(
  request: NextRequest,
  from: NextResponse,
  pathname: string,
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}
