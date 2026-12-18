"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

/**
 * Last-resort fallback for any page below the root layout, so an unexpected
 * error shows a way out instead of the bare default page. In production the
 * message of a server error is replaced by a digest that matches the logs.
 * (Not named Error: that would shadow the global used in `instanceof Error`.)
 */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => console.error(error), [error]);
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <main
      role="alert"
      className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center"
    >
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-muted text-sm">
        The page couldn&apos;t load. Try again, or go back to your portfolios.
        {digest && <> (Error {digest})</>}
      </p>
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => retry()}
          className="border-border hover:bg-card rounded-md border px-3 py-1.5 text-sm"
        >
          Try again
        </button>
        <Link
          href="/portfolios"
          className="text-accent self-center text-sm hover:underline"
        >
          Portfolios
        </Link>
      </div>
    </main>
  );
}
