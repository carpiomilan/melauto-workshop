"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { DATE, UUID } from "@/lib/format";
import { zoned } from "@/lib/time";
import { CONFLICT_MESSAGE, failed, type FormState } from "@/lib/form-state";

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}

type Supabase = Awaited<ReturnType<typeof staffClient>>;

/** Validates the booking form and works out times and the customer (from the vehicle). */
async function parse(supabase: Supabase, formData: FormData) {
  const vehicleId = String(formData.get("vehicle_id") ?? "");
  const staffId = String(formData.get("staff_id") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const duration = Number(formData.get("duration"));
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if ((vehicleId && !UUID.test(vehicleId)) || (staffId && !UUID.test(staffId)) || !DATE.test(date) || !m
      || !Number.isInteger(duration) || duration < 15 || duration > 12 * 60) {
    return null;
  }
  const starts = zoned(date, Number(m[1]) * 60 + Number(m[2]));

  // The vehicle's owner; with no vehicle, the customer it was started from (customer page).
  const formCustomer = String(formData.get("customer_id") ?? "");
  let customerId: string | null = UUID.test(formCustomer) ? formCustomer : null;
  if (vehicleId) {
    const { data, error } = await supabase.from("vehicles").select("customer_id").eq("id", vehicleId).single();
    if (error) throw error;
    customerId = data.customer_id;
  }

  return {
    date,
    row: {
      vehicle_id: vehicleId || null,
      customer_id: customerId,
      staff_id: staffId || null,
      starts_at: starts,
      ends_at: new Date(Date.parse(starts) + duration * 60_000).toISOString(),
      title: String(formData.get("title") ?? "").trim() || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
    },
  };
}

export async function createBooking(prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await staffClient();
  const parsed = await parse(supabase, formData);
  if (!parsed) return failed(prev, formData, "Check the date, time and length.");
  const { error } = await supabase.from("bookings").insert(parsed.row);
  if (error) return failed(prev, formData, "Couldn't save the booking. Try again.");
  revalidatePath("/diary");
  redirect(`/diary?date=${parsed.date}`);
}

/** Conflict-safe: only writes if the booking hasn't changed since the form was opened. */
export async function updateBooking(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad booking");
  const supabase = await staffClient();
  const parsed = await parse(supabase, formData);
  if (!parsed) return failed(prev, formData, "Check the date, time and length.");
  let query = supabase.from("bookings").update(parsed.row).eq("id", id);
  if (formData.get("force") !== "1") query = query.eq("updated_at", String(formData.get("updated_at")));
  const { data, error } = await query.select("id");
  if (error) return failed(prev, formData, "Couldn't save the booking. Try again.");
  if (data.length === 0) return failed(prev, formData, CONFLICT_MESSAGE, true);
  revalidatePath("/diary");
  revalidatePath(`/bookings/${id}`);
  redirect(`/bookings/${id}?saved=1`);
}

export async function cancelBooking(id: string, date: string) {
  if (!UUID.test(id) || !DATE.test(date)) throw new Error("Bad booking");
  const supabase = await staffClient();
  const { error } = await supabase.from("bookings").update({ cancelled_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
  revalidatePath("/diary");
  redirect(`/diary?date=${date}`);
}

/** Opens (creates) the job card for a booking, or goes to it if it already exists. */
export async function openJobCard(bookingId: string) {
  if (!UUID.test(bookingId)) throw new Error("Bad booking");
  const supabase = await staffClient();
  const { data: b, error } = await supabase
    .from("bookings")
    .select("invoice_id, customer_id, vehicle_id, title, vehicles(odometer)")
    .eq("id", bookingId)
    .single();
  if (error) throw error;

  let invoiceId = b.invoice_id;
  if (!invoiceId) {
    const { data: inv, error: insertError } = await supabase
      .from("invoices")
      .insert({
        doc_type: "invoice",
        customer_id: b.customer_id,
        vehicle_id: b.vehicle_id,
        description: b.title,
        odometer: b.vehicles?.odometer ?? null,
        price_includes_tax: true, // the shop prices GST-inclusive (5,326 of 5,332 WS invoices)
      })
      .select("id")
      .single();
    if (insertError) throw insertError;
    invoiceId = inv.id;
    const { error: linkError } = await supabase.from("bookings").update({ invoice_id: invoiceId }).eq("id", bookingId);
    if (linkError) throw linkError;
    revalidatePath("/diary");
  }
  redirect(`/jobs/${invoiceId}`);
}
