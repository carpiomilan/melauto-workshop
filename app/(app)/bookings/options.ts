import { customerName, vehicleName } from "@/lib/format";
import type { requireStaff } from "@/lib/staff";
import type { Option } from "../search/actions";

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

/** Mechanics for the booking form. Vehicles are searched as you type, never listed in full. */
export async function bookingMechanics(supabase: Supabase) {
  const { data, error } = await supabase.from("staff").select("id, full_name").eq("role", "mechanic").eq("active", true).order("full_name");
  if (error) throw error;
  return data;
}

/** The picker label for one vehicle (the booking's current one). */
export async function vehicleOption(supabase: Supabase, id: string | null): Promise<Option | null> {
  if (!id) return null;
  const { data, error } = await supabase
    .from("vehicles")
    .select("id, rego, make, model, customers(first_name, last_name, company_name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, label: [vehicleName(data), customerName(data.customers)].filter(Boolean).join(" — ") } : null;
}
