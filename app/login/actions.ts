"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { DEV_COOKIE } from "@/lib/dev-mode";

export async function login(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  // Same message for every failure: don't reveal which emails have accounts.
  if (error) redirect("/login?error=1");
  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  // "local" = this device only. The library default ("global") signs the account out on
  // every device, so one person signing out would kick everyone sharing the login.
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(DEV_COOKIE); // developer mode ends with the session
  redirect("/login");
}
