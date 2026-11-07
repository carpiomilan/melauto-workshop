import { requireStaff } from "@/lib/staff";
import { DATE, UUID } from "@/lib/format";
import { todayISO } from "@/lib/time";
import { BookingForm } from "../booking-form";
import { createBooking } from "../actions";
import { bookingOptions } from "../options";

// Per-user, uncached page: render per request (the layout's opt-out doesn't carry down).
export const instant = false;

export default async function NewBookingPage({ searchParams }: PageProps<"/bookings/new">) {
  const { date, time, staff } = await searchParams;
  const { supabase } = await requireStaff();
  const { vehicles, mechanics } = await bookingOptions(supabase);
  const startMin = Number(time);

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">New booking</h1>
      <BookingForm
        action={createBooking}
        vehicles={vehicles}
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
