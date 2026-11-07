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
