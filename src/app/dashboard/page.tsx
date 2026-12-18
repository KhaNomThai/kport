import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { createClient } from "@/lib/supabase/server";

// Placeholder until Step 9 builds the real dashboard.
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-6 py-16">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <Link
            href="/transactions"
            className="text-accent text-sm hover:underline"
          >
            Transactions
          </Link>
        </div>
        <SignOutButton />
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Account />
      </Suspense>
      <p className="text-muted">
        Coming soon: portfolio summary, holdings and charts.
      </p>
    </main>
  );
}

async function Account() {
  const supabase = await createClient();
  const [{ data: claims }, { data: portfolios }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("portfolios").select("name"),
  ]);
  return (
    <p>
      Signed in as <strong>{String(claims?.claims.email ?? "unknown")}</strong>{" "}
      · Portfolio: {portfolios?.map((p) => p.name).join(", ") || "none"}
    </p>
  );
}
