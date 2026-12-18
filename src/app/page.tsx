import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">KPort</h1>
      <p className="text-muted text-lg">
        Kulachart&apos;s stock portfolio — US stocks and ETFs, tracked from a
        transaction ledger and viewed in Thai baht.
      </p>
      <Link
        href="/portfolios"
        className="bg-accent w-fit rounded-md px-4 py-2 font-medium text-white hover:opacity-90 dark:text-black"
      >
        Open portfolios
      </Link>
    </main>
  );
}
