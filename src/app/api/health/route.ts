import { connection } from "next/server";

/** Liveness check for uptime monitors: public, no database call, never cached. */
export async function GET() {
  await connection(); // render per request, so a 200 means the server really answered
  return Response.json(
    {
      status: "ok",
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
      time: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
