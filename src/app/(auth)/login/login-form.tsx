"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type AuthState, signIn, signUp } from "./actions";

const input = "border-border bg-card rounded-md border px-3 py-2";

/**
 * Sign-in and sign-up share one form. The autocomplete hints (username,
 * current-password, new-password) are what let the browser's password manager
 * offer to save the password and fill it in next time.
 */
export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const signup = mode === "signup";
  const [state, action, pending] = useActionState<AuthState, FormData>(
    signup ? signUp : signIn,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="identifier" className="text-sm font-medium">
        {signup ? "Username" : "Username or email"}
      </label>
      <input
        id="identifier"
        name={signup ? "username" : "identifier"}
        required
        autoComplete="username"
        autoCapitalize="none"
        className={input}
      />
      <label htmlFor="password" className="text-sm font-medium">
        Password
      </label>
      <input
        id="password"
        name="password"
        type="password"
        required
        minLength={signup ? 8 : undefined}
        autoComplete={signup ? "new-password" : "current-password"}
        className={input}
      />
      {signup && (
        <>
          <label htmlFor="confirm" className="text-sm font-medium">
            Confirm password
          </label>
          <input
            id="confirm"
            name="confirm"
            type="password"
            required
            autoComplete="new-password"
            className={input}
          />
        </>
      )}
      <button
        type="submit"
        disabled={pending}
        className="bg-accent rounded-md px-4 py-2 font-medium text-white disabled:opacity-60 dark:text-black"
      >
        {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
      </button>
      {state.error && (
        <p role="alert" className="text-loss text-sm">
          {state.error}
        </p>
      )}
      <p className="text-muted text-sm">
        {signup ? "Already have an account? " : "New to KPort? "}
        <Link
          href={signup ? "/login" : "/signup"}
          className="text-accent hover:underline"
        >
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
