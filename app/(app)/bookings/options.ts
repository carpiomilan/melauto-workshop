import { customerName, vehicleName } from "@/lib/format";
import type { requireStaff } from "@/lib/staff";

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

/** Vehicles (with owner) and mechanics for the booking form's dropdowns. */
export async function bookingOptions(supabase: Supabase) {
  const [vehicles, mechanics] = await Promise.all([
    supabase
      .from("vehicles")
      .select("id, rego, make, model, customers(first_name, last_name, company_name)")
      .order("rego"),
    supabase.from("staff").select("id, full_name").eq("role", "mechanic").eq("active", true).order("full_name"),
  ]);
  if (vehicles.error) throw vehicles.error;
  if (mechanics.error) throw mechanics.error;
  return {
    vehicles: vehicles.data.map((v) => ({
      id: v.id,
      label: [vehicleName(v), customerName(v.customers)].filter(Boolean).join(" — "),
    })),
    mechanics: mechanics.data,
  };
}
