"use client";

import { switchBranch } from "./branch-actions";

/** Branch picker for logins with more than one branch; submits on change. */
export function BranchSwitcher({ branches, current }: { branches: { id: string; name: string }[]; current: string }) {
  return (
    <form action={switchBranch}>
      <select
        name="branch"
        defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        aria-label="Branch"
        className="rounded border border-line bg-white px-2 py-0.5 text-sm font-bold text-ink"
      >
        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <noscript><button className="ml-1 text-xs">Go</button></noscript>
    </form>
  );
}
