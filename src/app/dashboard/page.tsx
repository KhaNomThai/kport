import Link from "next/link";

// Placeholder until Step 9 builds the real dashboard.
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-6 py-16">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="text-muted">
        Coming soon: portfolio summary, holdings and charts.
      </p>
      <Link href="/" className="text-accent underline-offset-4 hover:underline">
        ← Back home
      </Link>
    </main>
  );
}
