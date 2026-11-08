"use client";

import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../submit-button";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";
const ROLES = [["mechanic", "Mechanic"], ["advisor", "Advisor (front counter)"], ["admin", "Admin"]] as const;

function Message({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm">{state.error}</p>;
  if (state.ok) return <p role="status" className="rounded border border-teal-300 bg-teal-50 p-2 text-sm">{state.ok}</p>;
  return null;
}

export function AddStaffForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  return (
    <form key={state.n} action={formAction} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" autoComplete="off">
      <div className="sm:col-span-2 lg:col-span-4"><Message state={state} /></div>
      <label className="flex flex-col gap-1 text-sm">
        Name
        <input name="full_name" required defaultValue={v.full_name} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Email (their login)
        <input name="email" type="email" required defaultValue={v.email} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Role
        <select name="role" defaultValue={v.role ?? "mechanic"} className={field}>
          {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Temporary password
        <input name="password" type="text" required minLength={8} defaultValue={v.password} autoComplete="new-password" className={field} />
      </label>
      <div className="sm:col-span-2 lg:col-span-4">
        <SubmitButton pendingText="Adding…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Add staff member</SubmitButton>
      </div>
    </form>
  );
}

export function StaffRowForm({
  action, resetAction, person, email, isMe,
}: {
  action: Action;
  resetAction: Action;
  person: { full_name: string; role: string; active: boolean };
  email: string;
  isMe: boolean;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const [resetState, resetFormAction] = useActionState(resetAction, initialFormState);
  const v = state.values
    ? { full_name: state.values.full_name, role: state.values.role, active: state.values.active === "on" }
    : person;
  return (
    <div className={`grid gap-2 border-b border-line p-4 last:border-b-0 ${person.active ? "" : "bg-canvas"}`}>
      <form key={state.n} action={formAction} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_12rem_auto_auto]">
        <label className="flex flex-col gap-1 text-sm">
          Name {isMe && <span className="text-muted">(you)</span>}
          <input name="full_name" required defaultValue={v.full_name} className={field} />
        </label>
        <div className="flex flex-col gap-1 text-sm">
          Login email
          <span className="truncate py-1.5 text-muted">{email || "—"}</span>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Role
          <select name="role" defaultValue={v.role} className={field}>
            {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={v.active} /> Active
        </label>
        <SubmitButton pendingText="Saving…" className="rounded border border-accent px-3 py-1.5 text-accent">Save</SubmitButton>
      </form>
      <Message state={state} />
      <form key={`r${resetState.n}`} action={resetFormAction} className="flex flex-wrap items-center gap-2 text-sm" autoComplete="off">
        <span className="text-muted">Locked out?</span>
        <input name="password" type="text" minLength={8} required placeholder="New temporary password" autoComplete="new-password" className="rounded border border-line px-2 py-1" />
        <SubmitButton pendingText="Resetting…" className="rounded border border-line bg-btn px-3 py-1">Reset password</SubmitButton>
      </form>
      <Message state={resetState} />
    </div>
  );
}

export function ChangePasswordForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.n} action={formAction} className="grid max-w-sm gap-3 p-4">
      <Message state={state} />
      <label className="flex flex-col gap-1 text-sm">
        New password (at least 8 characters)
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Type it again
        <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </label>
      <div>
        <SubmitButton pendingText="Changing…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Change password</SubmitButton>
      </div>
    </form>
  );
}
