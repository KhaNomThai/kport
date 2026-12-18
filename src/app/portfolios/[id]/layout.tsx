import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExportMenu } from "@/components/export-menu";
import { SignOutButton } from "@/components/sign-out-button";
import { SymbolSearch } from "@/components/symbol-search";
import { listPortfolios } from "@/lib/data/portfolio";
import { createClient } from "@/lib/supabase/server";
import { PortfolioSettings } from "../portfolio-forms";

const link = "text-accent text-sm hover:underline";
const menu =
  "border-border bg-background absolute z-10 mt-1 flex w-64 flex-col rounded-md border py-1 text-sm shadow-lg";

/** Shared header for one portfolio's pages: switcher, tabs, export, settings. */
export default function PortfolioLayout({
  children,
  params,
}: LayoutProps<"/portfolios/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Reads the session cookie and params, so it streams inside Suspense. */}
      <Suspense fallback={<div className="h-9" />}>
        <Header params={params} />
      </Suspense>
      {children}
    </main>
  );
}

async function Header({
  params,
}: Pick<LayoutProps<"/portfolios/[id]">, "params">) {
  const { id } = await params;
  const portfolios = await listPortfolios(await createClient());
  const current = portfolios.find((p) => p.id === id);
  if (!current) notFound();
  const base = `/portfolios/${id}`;

  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <nav className="flex flex-wrap items-baseline gap-4">
        {/* Native <details>: a keyboard-accessible dropdown with no client JS. */}
        <details className="relative">
          <summary className="cursor-pointer list-none text-2xl font-semibold [&::-webkit-details-marker]:hidden">
            {current.name} <span className="text-muted text-base">▾</span>
          </summary>
          <ul className={menu}>
            {portfolios.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/portfolios/${p.id}`}
                  aria-current={p.id === id ? "page" : undefined}
                  className="hover:bg-card aria-[current=page]:text-accent block px-3 py-1.5"
                >
                  {p.name}
                </Link>
              </li>
            ))}
            <li className="border-border mt-1 border-t pt-1">
              <Link
                href="/portfolios"
                className="hover:bg-card block px-3 py-1.5"
              >
                All portfolios
              </Link>
            </li>
          </ul>
        </details>
        <Link href={base} className={link}>
          Dashboard
        </Link>
        <Link href={`${base}/transactions`} className={link}>
          Transactions
        </Link>
        <Link href={`${base}/import`} className={link}>
          Import
        </Link>
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <SymbolSearch className="w-full sm:w-56" />
        <ExportMenu portfolioId={id} />
        <details className="relative">
          <summary className="border-border hover:bg-card cursor-pointer list-none rounded-md border px-3 py-1.5 text-sm [&::-webkit-details-marker]:hidden">
            Settings
          </summary>
          <div className={`${menu} right-0 w-80 p-4`}>
            <PortfolioSettings id={id} name={current.name} />
          </div>
        </details>
        <Link href="/account" className={link}>
          Account
        </Link>
        <SignOutButton />
      </div>
    </header>
  );
}
