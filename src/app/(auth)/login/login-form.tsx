"use client";

import { useActionState } from "react";
import { type LoginState, sendMagicLink } from "./actions";

export function LoginForm({ initialError }: { initialError?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    sendMagicLink,
    initialError
      ? { status: "error", message: initialError }
      : { status: "idle" },
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        className="border-border bg-card rounded-md border px-3 py-2"
      />
      <button
        type="submit"
        disabled={pending}
        className="bg-accent rounded-md px-4 py-2 font-medium text-white disabled:opacity-60 dark:text-black"
      >
        {pending ? "Sending…" : "Send magic link"}
      </button>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={
            state.status === "error" ? "text-loss text-sm" : "text-gain text-sm"
          }
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
