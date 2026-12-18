"use client";

import { useActionState } from "react";
import { type LinkEmailState, linkEmail } from "./actions";

export function LinkEmailForm() {
  const [state, action, pending] = useActionState<LinkEmailState, FormData>(
    linkEmail,
    { status: "idle" },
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
      <label htmlFor="current-password" className="text-sm font-medium">
        Current password
      </label>
      <input
        id="current-password"
        name="password"
        type="password"
        required
        autoComplete="current-password"
        className="border-border bg-card rounded-md border px-3 py-2"
      />
      <button
        type="submit"
        disabled={pending}
        className="bg-accent rounded-md px-4 py-2 font-medium text-white disabled:opacity-60 dark:text-black"
      >
        {pending ? "Sending…" : "Send confirmation link"}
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
