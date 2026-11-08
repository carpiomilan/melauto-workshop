"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { UUID } from "@/lib/format";
import { syncXero } from "@/lib/xero";

async function counterStaff() {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") throw new Error("Only advisors and admins can send to Xero.");
  return supabase;
}

export async function sendNow() {
  await counterStaff();
  const result = await syncXero();
  revalidatePath("/xero");
  redirect(`/xero?result=${encodeURIComponent(result)}`);
}

/** Puts a failed or unsure row back in the queue (after checking Xero), then sends. */
export async function retry(table: "invoices" | "payments", id: string) {
  if (!UUID.test(id) || (table !== "invoices" && table !== "payments")) throw new Error("Bad row");
  const supabase = await counterStaff();
  const { error } = await supabase.from(table).update({ xero_sync_status: "failed" }).eq("id", id).eq("xero_sync_status", "sending");
  if (error) throw error;
  return sendNow();
}

/** A refund someone has entered in Xero by hand: off the list. */
export async function markEnteredByHand(id: string) {
  if (!UUID.test(id)) throw new Error("Bad payment");
  const supabase = await counterStaff();
  const { error } = await supabase.from("payments").update({ xero_sync_status: "entered by hand", xero_error: null }).eq("id", id).eq("xero_sync_status", "manual");
  if (error) throw error;
  revalidatePath("/xero");
}
