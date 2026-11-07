"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/staff";
import { DATE, UUID } from "@/lib/format";
import { zoned } from "@/lib/time";

/** Drag-and-drop: move a booking to a new start time and/or mechanic, keeping its length. */
export async function moveBooking(id: string, staffId: string | null, date: string, startMin: number) {
  if (!UUID.test(id) || (staffId !== null && !UUID.test(staffId)) || !DATE.test(date)
      || !Number.isInteger(startMin) || startMin < 0 || startMin >= 24 * 60) {
    throw new Error("Bad move");
  }
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");

  const { data: b, error } = await supabase.from("bookings").select("starts_at, ends_at").eq("id", id).single();
  if (error) throw error;
  const starts = zoned(date, startMin);
  const ends = new Date(Date.parse(starts) + (Date.parse(b.ends_at) - Date.parse(b.starts_at))).toISOString();

  const { error: updateError } = await supabase
    .from("bookings")
    .update({ starts_at: starts, ends_at: ends, staff_id: staffId })
    .eq("id", id);
  if (updateError) throw updateError;
  revalidatePath("/diary");
}
