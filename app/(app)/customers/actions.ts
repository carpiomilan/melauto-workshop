"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { customerName, UUID } from "@/lib/format";
import { CONFLICT_MESSAGE, failed, type FormState } from "@/lib/form-state";

const STATES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;

/** Validates the customer form. Returns the row, or an error message. */
function parse(fd: FormData) {
  const row = {
    customer_type: fd.get("customer_type") === "company" ? "company" : "individual",
    first_name: str(fd, "first_name"),
    last_name: str(fd, "last_name"),
    company_name: str(fd, "company_name"),
    mobile: str(fd, "mobile"),
    phone: str(fd, "phone"),
    email: str(fd, "email")?.toLowerCase() ?? null,
    address1: str(fd, "address1"),
    suburb: str(fd, "suburb"),
    state: str(fd, "state")?.toUpperCase() ?? null,
    postcode: str(fd, "postcode"),
    preferred_contact: ["email", "sms", "document", "none"].find((c) => c === fd.get("preferred_contact")) ?? "sms",
    cash_or_account: fd.get("cash_or_account") === "account" ? "account" : "cash",
    abn: str(fd, "abn"),
    notes: str(fd, "notes"),
  };
  if (!row.first_name && !row.last_name && !row.company_name) return { error: "Enter a name (or a company name)." };
  if (row.email && !EMAIL.test(row.email)) return { error: "Check the email address." };
  if (row.state && !STATES.includes(row.state)) return { error: "State must be one of " + STATES.join(", ") + "." };
  return { row };
}

/** Possible existing customers with the same mobile or email (to avoid duplicates). */
async function lookalikes(supabase: Awaited<ReturnType<typeof staffClient>>, row: { mobile: string | null; email: string | null }, exceptId?: string) {
  const digits = (row.mobile ?? "").replace(/\D/g, "");
  const safeEmail = row.email && !/[,()"]/.test(row.email) ? row.email : null; // filter-string safe
  const filters = [...(digits.length >= 8 ? [`mobile_digits.eq.${digits}`, `phone_digits.eq.${digits}`] : []), ...(safeEmail ? [`email.eq.${safeEmail}`] : [])];
  if (!filters.length) return [];
  let q = supabase.from("customers").select("id, first_name, last_name, company_name, mobile, email").or(filters.join(",")).limit(5);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return (data ?? []).map((c) => ({ href: `/customers/${c.id}`, label: `${customerName(c)} · ${c.mobile ?? ""} ${c.email ?? ""}`.trim() }));
}

const safeReturn = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : null; // same-site paths only
};

export async function createCustomer(prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await staffClient();
  const parsed = parse(formData);
  if (!parsed.row) return failed(prev, formData, parsed.error!);

  if (formData.get("confirm_new") !== "on") {
    const matches = await lookalikes(supabase, parsed.row);
    if (matches.length) {
      return { ...failed(prev, formData, "This mobile or email already belongs to a customer. Open them instead, or tick “This is a new customer”."), matches };
    }
  }
  const { data, error } = await supabase.from("customers").insert(parsed.row).select("id").single();
  if (error) return failed(prev, formData, "Couldn't save the customer. Try again.");
  revalidatePath("/search");
  const back = safeReturn(formData.get("return_to"));
  redirect(back ? `${back}${back.includes("?") ? "&" : "?"}customer=${data.id}` : `/customers/${data.id}?added=1`);
}

/** Conflict-safe edit (same pattern as job cards and bookings). */
export async function updateCustomer(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad customer");
  const supabase = await staffClient();
  const parsed = parse(formData);
  if (!parsed.row) return failed(prev, formData, parsed.error!);
  let q = supabase.from("customers").update(parsed.row).eq("id", id);
  if (formData.get("force") !== "1") q = q.eq("updated_at", String(formData.get("updated_at")));
  const { data, error } = await q.select("id");
  if (error) return failed(prev, formData, "Couldn't save. Try again.");
  if (data.length === 0) return failed(prev, formData, CONFLICT_MESSAGE, true);
  revalidatePath(`/customers/${id}`);
  return { n: prev.n + 1, ok: "Saved." };
}
