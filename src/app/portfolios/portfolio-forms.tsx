"use client";

import { useActionState } from "react";
import {
  type PortfolioActionState,
  createPortfolio,
  deletePortfolio,
  renamePortfolio,
} from "./actions";

const input = "border-border bg-card rounded-md border px-3 py-1.5 text-sm";
const button =
  "border-border hover:bg-card rounded-md border px-3 py-1.5 text-sm disabled:opacity-60";

function FormError({ state }: { state: PortfolioActionState }) {
  return state.error ? (
    <p role="alert" className="text-loss text-sm">
      {state.error}
    </p>
  ) : null;
}

export function NewPortfolioForm() {
  const [state, action, pending] = useActionState(createPortfolio, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          name="name"
          required
          maxLength={40}
          placeholder="New portfolio name"
          aria-label="New portfolio name"
          className={`${input} flex-1`}
        />
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Creating…" : "Create"}
        </button>
      </div>
      <FormError state={state} />
    </form>
  );
}

/** Rename + delete for one portfolio. Delete asks for the name, since it removes every trade in it. */
export function PortfolioSettings({ id, name }: { id: string; name: string }) {
  const [renameState, rename, renaming] = useActionState(renamePortfolio, {});
  const [deleteState, remove, deleting] = useActionState(deletePortfolio, {});
  return (
    <div className="flex flex-col gap-4">
      <form action={rename} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <label htmlFor="rename" className="text-sm font-medium">
          Name
        </label>
        <div className="flex gap-2">
          <input
            id="rename"
            name="name"
            required
            maxLength={40}
            defaultValue={name}
            className={`${input} flex-1`}
          />
          <button type="submit" disabled={renaming} className={button}>
            {renaming ? "Saving…" : "Rename"}
          </button>
        </div>
        <FormError state={renameState} />
      </form>
      <form action={remove} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <label
          htmlFor="confirm-delete"
          className="text-loss text-sm font-medium"
        >
          Delete this portfolio and all its transactions
        </label>
        <div className="flex gap-2">
          <input
            id="confirm-delete"
            name="confirm"
            required
            placeholder={`Type "${name}"`}
            autoComplete="off"
            className={`${input} flex-1`}
          />
          <button
            type="submit"
            disabled={deleting}
            className={`${button} text-loss`}
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
        </div>
        <FormError state={deleteState} />
      </form>
    </div>
  );
}
