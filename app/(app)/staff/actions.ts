"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireStaff } from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/format";
import { failed, type FormState } from "@/lib/form-state";

const ROLES = ["admin", "advisor", "mechanic"] as const;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD = 8;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const role = (fd: FormData) => ROLES.find((r) => r === fd.get("role"));
// Supabase refuses passwords found in known data leaks (leaked-password protection is on).
const WEAK = "That password is too common: it's on lists of leaked passwords. Pick a less guessable one (e.g. three random words and a number).";
const isWeak = (e: { code?: string; message?: string } | null) => e?.code === "weak_password" || /weak|easy to guess|pwned/i.test(e?.message ?? "");
// The database refuses to remove the last active admin; pass that message through.
const friendly = (message: string, fallback: string) =>
  /at least one active admin/i.test(message) ? "There must always be at least one active admin. Make someone else an admin first." : fallback;

/** Admin: create a staff member's login (email + temporary password) and staff row. */
export async function createStaff(prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const fullName = str(formData, "full_name");
  const email = str(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const r = role(formData);
  if (!fullName) return failed(prev, formData, "Enter their name.");
  if (!EMAIL.test(email)) return failed(prev, formData, "Enter a valid email.");
  if (!r) return failed(prev, formData, "Pick a role.");
  if (password.length < MIN_PASSWORD) return failed(prev, formData, `Temporary password needs at least ${MIN_PASSWORD} characters.`);

  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !created.user) {
    return failed(prev, formData, isWeak(error) ? WEAK : /already/i.test(error?.message ?? "") ? "That email already has a login." : "Couldn't create the login. Try again.");
  }
  // Staff row through the admin's own session, so RLS (admins only) still applies.
  const { error: staffError } = await supabase.from("staff").insert({ id: created.user.id, full_name: fullName, role: r });
  // They get the branch this admin is working in; other branch access is set by the developers.
  const { error: branchError } = staffError ? { error: null } : await supabase.rpc("grant_current_branch", { new_staff: created.user.id });
  if (staffError || branchError) {
    if (!staffError) await admin.from("staff").delete().eq("id", created.user.id); // no branch, so only the secret key can see it
    await admin.auth.admin.deleteUser(created.user.id); // don't leave a login with no staff row or branch
    return failed(prev, formData, "Couldn't add them as staff. Try again.");
  }
  revalidatePath("/staff");
  revalidatePath("/diary");
  return { n: prev.n + 1, ok: `Added ${fullName}. Give them their email and temporary password; they can change it under My account.` };
}

/** Admin: change someone's name, role or active status. */
export async function updateStaff(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad staff id");
  const { supabase } = await requireAdmin();
  const fullName = str(formData, "full_name");
  const r = role(formData);
  if (!fullName || !r) return failed(prev, formData, "Name and role are required.");
  const { error } = await supabase
    .from("staff")
    .update({ full_name: fullName, role: r, active: formData.get("active") === "on" })
    .eq("id", id);
  if (error) return failed(prev, formData, friendly(error.message, "Couldn't save. Try again."));
  revalidatePath("/staff");
  revalidatePath("/diary");
  return { n: prev.n + 1, ok: "Saved." };
}

/** Admin: set a new temporary password for someone who's locked out. */
export async function resetPassword(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad staff id");
  await requireAdmin();
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return failed(prev, formData, `At least ${MIN_PASSWORD} characters.`);
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  if (error) return failed(prev, formData, isWeak(error) ? WEAK : "Couldn't reset the password. Try again.");
  return { n: prev.n + 1, ok: "Password reset. Tell them the new temporary password." };
}

/** Anyone: change their own password. */
export async function changeOwnPassword(prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return failed(prev, formData, `At least ${MIN_PASSWORD} characters.`);
  if (password !== formData.get("confirm")) return failed(prev, formData, "The two passwords don't match.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return failed(prev, formData, isWeak(error) ? WEAK : /different|same/i.test(error.message) ? "Pick a password different from your current one." : "Couldn't change your password. Try again.");
  // Supabase signs this account out on every OTHER device when the password changes
  // (verified locally), so say so: anyone sharing the login must sign in again.
  return { n: prev.n + 1, ok: "Password changed. Any other device using this login will need to sign in again with the new password." };
}
