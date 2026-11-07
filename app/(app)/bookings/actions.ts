"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { DATE, UUID } from "@/lib/format";
import { zoned } from "@/lib/time";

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
    throw new Error("Check the booking details");
  }
  const starts = zoned(date, Number(m[1]) * 60 + Number(m[2]));

  let customerId: string | null = null;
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

export async function createBooking(formData: FormData) {
  const supabase = await staffClient();
  const { date, row } = await parse(supabase, formData);
  const { error } = await supabase.from("bookings").insert(row);
  if (error) throw error;
  revalidatePath("/diary");
  redirect(`/diary?date=${date}`);
}

export async function updateBooking(id: string, formData: FormData) {
  if (!UUID.test(id)) throw new Error("Bad booking");
  const supabase = await staffClient();
  const { date, row } = await parse(supabase, formData);
  const { error } = await supabase.from("bookings").update(row).eq("id", id);
  if (error) throw error;
  revalidatePath("/diary");
  redirect(`/diary?date=${date}`);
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
