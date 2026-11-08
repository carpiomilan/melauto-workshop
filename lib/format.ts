type CustomerName = { first_name: string | null; last_name: string | null; company_name: string | null } | null;

export function customerName(c: CustomerName): string {
  if (!c) return "";
  return c.company_name || [c.first_name, c.last_name].filter(Boolean).join(" ");
}

type VehicleName = { rego: string | null; make: string | null; model: string | null } | null;

export function vehicleName(v: VehicleName): string {
  if (!v) return "";
  return [v.rego, [v.make, v.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
}

export function money(n: number | string | null | undefined): string {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(Number(n ?? 0));
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-11-08" (or a timestamp) → "08/11/2026". */
export const ddmmyyyy = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");
