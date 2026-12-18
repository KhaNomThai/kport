import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { isPlaceholderEmail } from "@/lib/auth/username";
import { createClient } from "@/lib/supabase/server";
import { LinkEmailForm } from "./link-email-form";

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 px-6 py-8">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="text-2xl font-semibold">Account</h1>
          <Link
            href="/portfolios"
            className="text-accent text-sm hover:underline"
          >
            Portfolios
          </Link>
        </div>
        <SignOutButton />
      </header>
      {/* Reads the session cookie, so it streams inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <AccountDetails searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AccountDetails({
  searchParams,
}: Pick<PageProps<"/account">, "searchParams">) {
  const { status } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .maybeSingle();
  const email = data.user?.email;
  const linked = !isPlaceholderEmail(email);

  return (
    <>
      {status === "email-confirmed" && (
        <p role="status" className="text-gain text-sm">
          Email confirmed.
        </p>
      )}
      {status === "link-failed" && (
        <p role="alert" className="text-loss text-sm">
          That confirmation link is invalid or expired. Open it in the same
          browser you requested it from, or send a new one.
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted">Username</dt>
        <dd>{profile?.username ?? "—"}</dd>
        <dt className="text-muted">Email</dt>
        <dd>{linked ? email : "Not linked"}</dd>
      </dl>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">
          {linked ? "Change email" : "Link an email"}
        </h2>
        <p className="text-muted text-sm">
          Then you can sign in with your email as well as your username.
        </p>
        <LinkEmailForm />
      </section>
    </>
  );
}
