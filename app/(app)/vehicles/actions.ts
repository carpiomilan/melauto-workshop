"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { customerName, DATE, UUID } from "@/lib/format";
import { CONFLICT_MESSAGE, failed, type FormState } from "@/lib/form-state";

const STATES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"];

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}
type Supabase = Awaited<ReturnType<typeof staffClient>>;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v === null) return null;
  const n = Number(v.replace(/[,\s]/g, ""));
  return Number.isInteger(n) && n >= 0 ? n : NaN;
};

function parse(fd: FormData) {
  const rego = (str(fd, "rego") ?? "").toUpperCase().replace(/\s/g, "") || null;
  const vin = (str(fd, "vin") ?? "").toUpperCase().replace(/\s/g, "") || null;
  const row = {
    rego, vin,
    rego_state: str(fd, "rego_state")?.toUpperCase() ?? null,
    make: str(fd, "make"), model: str(fd, "model"), colour: str(fd, "colour"),
    year: int(fd, "year"), odometer: int(fd, "odometer"), next_service_km: int(fd, "next_service_km"),
    next_service: str(fd, "next_service"),
    notes: str(fd, "notes"),
  };
  if (!row.rego && !row.vin) return { error: "Enter a rego or a VIN." };
  if (row.rego && row.rego.length > 10) return { error: "Rego is at most 10 characters." };
  if (row.rego_state && !STATES.includes(row.rego_state)) return { error: "Rego state must be one of " + STATES.join(", ") + "." };
  if (Number.isNaN(row.year) || (row.year !== null && (row.year < 1900 || row.year > 2100))) return { error: "Check the year." };
  if (Number.isNaN(row.odometer) || Number.isNaN(row.next_service_km)) return { error: "Odometer and next service km are whole numbers." };
  if (row.next_service && !DATE.test(row.next_service)) return { error: "Check the next service date." };
  return { row };
}

const label = (v: { rego: string | null; make: string | null; model: string | null; customers: Parameters<typeof customerName>[0] }) =>
  [v.rego ?? "No rego", [v.make, v.model].filter(Boolean).join(" "), customerName(v.customers)].filter(Boolean).join(" · ");

/** Same VIN = same car (blocking). Same rego (now or previously) = maybe (warning). */
async function clashes(supabase: Supabase, row: { rego: string | null; vin: string | null }, exceptId?: string) {
  const sel = "id, rego, make, model, customers(first_name, last_name, company_name)";
  const vinHit = row.vin
    ? (await supabase.from("vehicles").select(sel).eq("vin", row.vin).neq("id", exceptId ?? "00000000-0000-0000-0000-000000000000").maybeSingle()).data
    : null;
  let regoHits: { href: string; label: string }[] = [];
  if (row.rego) {
    const [current, old] = await Promise.all([
      supabase.from("vehicles").select(sel).eq("rego", row.rego).neq("id", exceptId ?? "00000000-0000-0000-0000-000000000000").limit(5),
      supabase.from("vehicle_rego_history").select(`vehicles(${sel})`).eq("rego", row.rego).limit(5),
    ]);
    regoHits = [
      ...(current.data ?? []).map((v) => ({ href: `/vehicles/${v.id}`, label: label(v) })),
      ...(old.data ?? []).filter((h) => h.vehicles && h.vehicles.id !== exceptId)
        .map((h) => ({ href: `/vehicles/${h.vehicles!.id}`, label: `${label(h.vehicles!)} (used to have this rego)` })),
    ];
  }
  return { vinHit: vinHit ? { href: `/vehicles/${vinHit.id}`, label: label(vinHit) } : null, regoHits };
}

const safeReturn = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : null;
};

export async function createVehicle(prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await staffClient();
  const parsed = parse(formData);
  if (!parsed.row) return failed(prev, formData, parsed.error!);
  const customerId = str(formData, "customer_id");
  if (!customerId || !UUID.test(customerId)) return failed(prev, formData, "Pick the owner.");

  const { vinHit, regoHits } = await clashes(supabase, parsed.row);
  if (vinHit) {
    return { ...failed(prev, formData, "A vehicle with this VIN already exists: it's the same car. Open it instead (use Change owner there if it was sold)."), matches: [vinHit] };
  }
  if (regoHits.length && formData.get("confirm_different") !== "on") {
    return { ...failed(prev, formData, "This rego is already on file. If it's the same car, open it instead. If the plate moved to a different car, tick “It's a different car”."), matches: regoHits };
  }
  const { data, error } = await supabase.from("vehicles").insert({ ...parsed.row, customer_id: customerId }).select("id").single();
  if (error) return failed(prev, formData, "Couldn't save the vehicle. Try again.");
  revalidatePath(`/customers/${customerId}`);
  const back = safeReturn(formData.get("return_to"));
  redirect(back ? `${back}${back.includes("?") ? "&" : "?"}vehicle=${data.id}` : `/vehicles/${data.id}`);
}

/** Conflict-safe edit. A rego change is saved to rego history by a database trigger. */
export async function updateVehicle(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad vehicle");
  const supabase = await staffClient();
  const parsed = parse(formData);
  if (!parsed.row) return failed(prev, formData, parsed.error!);
  const { vinHit, regoHits } = await clashes(supabase, parsed.row, id);
  if (vinHit) return { ...failed(prev, formData, "Another vehicle already has this VIN."), matches: [vinHit] };
  if (regoHits.length && formData.get("confirm_different") !== "on") {
    return { ...failed(prev, formData, "Another vehicle has (or had) this rego. Tick “It's a different car” to save anyway."), matches: regoHits };
  }
  let q = supabase.from("vehicles").update(parsed.row).eq("id", id);
  if (formData.get("force") !== "1") q = q.eq("updated_at", String(formData.get("updated_at")));
  const { data, error } = await q.select("id");
  if (error) return failed(prev, formData, "Couldn't save. Try again.");
  if (data.length === 0) return failed(prev, formData, CONFLICT_MESSAGE, true);
  revalidatePath(`/vehicles/${id}`);
  return { n: prev.n + 1, ok: "Saved." };
}

/** The car was sold: new owner from now on. Past invoices keep the customer they were billed to. */
export async function changeOwner(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad vehicle");
  const customerId = str(formData, "customer_id");
  if (!customerId || !UUID.test(customerId)) return failed(prev, formData, "Pick the new owner.");
  const supabase = await staffClient();
  const { error } = await supabase.from("vehicles").update({ customer_id: customerId }).eq("id", id);
  if (error) return failed(prev, formData, "Couldn't change the owner. Try again.");
  revalidatePath(`/vehicles/${id}`);
  return { n: prev.n + 1, ok: "Owner changed. Past invoices stay with the previous owner." };
}
