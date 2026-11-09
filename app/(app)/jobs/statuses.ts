// WS's job statuses. The shop probably uses 2–3 of these (see docs/ws-analysis.md §6);
// trim after asking the floor. "finalised" is set by finalising (B4b), not picked here.
export const JOB_STATUSES = [
  ["booked", "Booked in"],
  ["in_progress", "Work in progress"],
  ["waiting_parts", "Waiting for parts"],
  ["waiting_approval", "Waiting for customer approval"],
  ["inspection", "Inspection in progress"],
  ["complete", "Job complete"],
  ["customer_notified", "Customer notified"],
  ["awaiting_finalise", "Complete, awaiting finalise"],
] as const;

// Same list as the invoice_lines.line_type check constraint.
export const LINE_TYPES = ["labour", "part", "consumable", "accessory", "tyre", "sublet", "freight"] as const;

export const STATUS_LABEL: Record<string, string> = {
  ...Object.fromEntries(JOB_STATUSES),
  finalised: "Finalised",
};

export const STATUS_BADGE: Record<string, string> = {
  booked: "bg-slate-100 text-slate-700",
  in_progress: "bg-teal-100 text-teal-800",
  waiting_parts: "bg-amber-100 text-amber-800",
  waiting_approval: "bg-orange-100 text-orange-800",
  inspection: "bg-sky-100 text-sky-800",
  complete: "bg-emerald-100 text-emerald-800",
  customer_notified: "bg-emerald-100 text-emerald-800",
  awaiting_finalise: "bg-indigo-100 text-indigo-800",
  finalised: "bg-ink text-white",
};

export const PAYMENT_METHODS = [
  ["eftpos", "EFTPOS"], ["card", "Credit card"], ["cash", "Cash"], ["bank_transfer", "Bank transfer"], ["other", "Other"],
] as const;

const LINE_GROUPS = [
  ["labour", "Labour"], ["part", "Parts"], ["consumable", "Consumables"], ["accessory", "Accessories"],
  ["tyre", "Tyres"], ["sublet", "Sublet"], ["freight", "Freight"],
] as const;

/** Lines grouped by type in WS's printout order (Labour, Parts, Consumables, …); untyped lines last as "Other". */
export function groupLines<T extends { line_type: string | null }>(lines: T[]) {
  const known = new Set<string>(LINE_GROUPS.map(([t]) => t));
  return [
    ...LINE_GROUPS.map(([type, label]) => ({ type: type as string, label: label as string, lines: lines.filter((l) => l.line_type === type) })),
    { type: "other", label: "Other", lines: lines.filter((l) => !l.line_type || !known.has(l.line_type)) },
  ].filter((g) => g.lines.length > 0);
}
