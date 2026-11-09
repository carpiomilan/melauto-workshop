import { requireStaff } from "@/lib/staff";
import { customerName, DATE, UUID } from "@/lib/format";
import { todayISO } from "@/lib/time";
import { BookingForm } from "../booking-form";
import { createBooking } from "../actions";
import { bookingMechanics, vehicleOption } from "../options";


export default async function NewBookingPage({ searchParams }: PageProps<"/bookings/new">) {
  const { date, time, staff, vehicle: vehicleParam, customer: customerParam } = await searchParams;
  const { supabase } = await requireStaff();
  // From a customer page: that customer, and their car if they have just one.
  const customerId = typeof customerParam === "string" && UUID.test(customerParam) ? customerParam : null;
  const { data: cust } = customerId
    ? await supabase.from("customers").select("id, first_name, last_name, company_name, vehicles(id)").eq("id", customerId).maybeSingle()
    : { data: null };
  const vehicleId = typeof vehicleParam === "string" && UUID.test(vehicleParam) ? vehicleParam
    : cust?.vehicles.length === 1 ? cust.vehicles[0].id : null;
  const [mechanics, vehicle] = await Promise.all([bookingMechanics(supabase), vehicleOption(supabase, vehicleId)]);
  const startMin = Number(time);

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New booking</h1>
      <BookingForm
        key={`${vehicle?.id ?? "none"}:${cust?.id ?? ""}`} // Next keeps the old page mounted: remount so a prefill shows
        customer={cust ? { id: cust.id, name: customerName(cust) } : null}
        action={createBooking}
        vehicle={vehicle}
        mechanics={mechanics}
        submitLabel="Add booking"
        defaults={{
          vehicleId: "",
          date: typeof date === "string" && DATE.test(date) ? date : todayISO(),
          startMin: Number.isInteger(startMin) && startMin >= 0 && startMin < 1440 ? startMin : 8 * 60,
          duration: 60,
          staffId: typeof staff === "string" && UUID.test(staff) ? staff : "",
          title: "",
          notes: "",
        }}
      />
    </section>
  );
}
