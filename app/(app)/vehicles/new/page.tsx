import { requireStaff } from "@/lib/staff";
import { customerName, UUID } from "@/lib/format";
import { VehicleForm } from "../vehicle-form";
import { createVehicle } from "../actions";

export default async function NewVehiclePage({ searchParams }: PageProps<"/vehicles/new">) {
  const { supabase } = await requireStaff();
  const { customer, return_to } = await searchParams;
  const returnTo = typeof return_to === "string" && return_to.startsWith("/") && !return_to.startsWith("//") ? return_to : undefined;

  let owner = null;
  if (typeof customer === "string" && UUID.test(customer)) {
    const { data } = await supabase.from("customers").select("id, first_name, last_name, company_name, mobile").eq("id", customer).maybeSingle();
    if (data) owner = { id: data.id, label: [customerName(data), data.mobile].filter(Boolean).join(" · ") };
  }

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New vehicle</h1>
      <VehicleForm
        key={owner?.id ?? "none"}
        action={createVehicle}
        owner={owner}
        returnTo={returnTo}
        submitLabel={returnTo ? "Add vehicle and go back" : "Add vehicle"}
        values={{ rego: "", rego_state: "VIC", vin: "", make: "", model: "", year: "", colour: "", odometer: "", next_service: "", next_service_km: "", notes: "" }}
      />
    </section>
  );
}
