import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { ImportView } from "./import-view";

export default function ImportPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="text-2xl font-semibold">Import</h1>
          <Link
            href="/transactions"
            className="text-accent text-sm hover:underline"
          >
            Transactions
          </Link>
        </div>
        <SignOutButton />
      </header>
      <p className="text-muted text-sm">
        Upload a CSV: the Google Sheet &ldquo;Transactions&rdquo; or
        &ldquo;Tickers&rdquo; tab, or a KPort export; or a KPort .json backup.
        Dates must be YYYY-MM-DD. Nothing is saved until you confirm.
      </p>
      <ImportView />
    </main>
  );
}
