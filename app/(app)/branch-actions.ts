"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { myBranches } from "@/lib/branch";
import { BRANCH_COOKIE } from "@/lib/supabase/server";

/** Switches this device to another branch the login has access to (set by the developers). */
export async function switchBranch(formData: FormData) {
  const id = String(formData.get("branch") ?? "");
  const { branches } = await myBranches();
  if (!branches.some((b) => b.id === id)) throw new Error("No access to that branch.");
  (await cookies()).set(BRANCH_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
