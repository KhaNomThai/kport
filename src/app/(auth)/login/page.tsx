import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Sign in to KPort</h1>
        <p className="text-muted mt-1 text-sm">
          We&apos;ll email you a one-time sign-in link.
        </p>
      </div>
      {/* searchParams is request data: read it inside Suspense so the page shell can prerender. */}
      <Suspense fallback={<LoginForm />}>
        <FormWithError searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function FormWithError({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { error } = await searchParams;
  return (
    <LoginForm
      initialError={
        error
          ? "That sign-in link is invalid or expired. Try again."
          : undefined
      }
    />
  );
}
