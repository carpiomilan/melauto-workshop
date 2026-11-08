import { requireStaff } from "@/lib/staff";
import { customerName, UUID } from "@/lib/format";
import { vehicleOption } from "../../bookings/options";
import { NewDocumentForm } from "./new-document-form";

export default async function NewDocumentPage({ searchParams }: PageProps<"/jobs/new">) {
  const { type, vehicle: vehicleId, customer: customerId } = await searchParams;
  const { supabase } = await requireStaff();
  const [vehicle, customer] = await Promise.all([
    vehicleOption(supabase, typeof vehicleId === "string" && UUID.test(vehicleId) ? vehicleId : null),
    typeof customerId === "string" && UUID.test(customerId)
      ? supabase.from("customers").select("id, first_name, last_name, company_name").eq("id", customerId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const c = customer.data;

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New job card or quote</h1>
      <NewDocumentForm
        key={`${vehicle?.id}:${c?.id}`} // Next keeps the old page mounted: remount so a prefill shows
        docType={type === "quote" ? "quote" : "invoice"}
        vehicle={vehicle}
        customer={c ? { id: c.id, label: customerName(c) } : null}
      />
    </section>
  );
}
