import { requireStaff } from "@/lib/staff";
import { DATE, UUID } from "@/lib/format";
import { todayISO } from "@/lib/time";
import { BookingForm } from "../booking-form";
import { createBooking } from "../actions";
import { bookingMechanics, vehicleOption } from "../options";


export default async function NewBookingPage({ searchParams }: PageProps<"/bookings/new">) {
  const { date, time, staff, vehicle: vehicleId } = await searchParams;
  const { supabase } = await requireStaff();
  const [mechanics, vehicle] = await Promise.all([
    bookingMechanics(supabase),
    vehicleOption(supabase, typeof vehicleId === "string" && UUID.test(vehicleId) ? vehicleId : null),
  ]);
  const startMin = Number(time);

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New booking</h1>
      <BookingForm
        key={vehicle?.id ?? "none"} // Next keeps the old page mounted: remount so a prefilled vehicle shows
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
