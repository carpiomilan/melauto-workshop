"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { failed, type FormState } from "@/lib/form-state";
import { DEV_COOKIE, DEV_MINUTES, passwordIsRight } from "@/lib/dev-mode";

export async function turnOnDevMode(prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin") return failed(prev, formData, "Only admins can use developer mode.");
  const { data: cutover } = await supabase.from("xero_settings").select("value").eq("key", "cutover_date").maybeSingle();
  if (cutover) return failed(prev, formData, "Developer mode is switched off after go-live.");
  const { data: me } = await supabase.auth.getUser();
  const password = String(formData.get("password") ?? "");
  if (!password || !me.user?.email || !(await passwordIsRight(me.user.email, password))) {
    return failed(prev, formData, "That password isn't right.");
  }
  (await cookies()).set(DEV_COOKIE, String(Date.now() + DEV_MINUTES * 60_000), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DEV_MINUTES * 60,
  });
  revalidatePath("/", "layout");
  redirect("/account");
}

export async function turnOffDevMode() {
  (await cookies()).delete(DEV_COOKIE);
  revalidatePath("/", "layout");
}
