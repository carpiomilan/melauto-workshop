"use client";

import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../submit-button";

export function DevModeForm({ action }: { action: (prev: FormState, formData: FormData) => Promise<FormState> }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.n} action={formAction} className="grid gap-2 text-sm">
      {state.error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-2">{state.error}</p>}
      <label className="flex flex-col gap-1">Your password
        <input name="password" type="password" required autoComplete="current-password" className="w-full min-w-0 rounded border border-line px-2 py-1.5" />
      </label>
      <div>
        <SubmitButton pendingText="Checking…" className="rounded border border-red-700 px-3 py-1.5 text-red-700 hover:bg-red-50">Turn on developer mode</SubmitButton>
      </div>
    </form>
  );
}
