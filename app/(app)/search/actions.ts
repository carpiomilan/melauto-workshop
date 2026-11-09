"use server";

import { requireStaff } from "@/lib/staff";
import { customerName, money, vehicleName } from "@/lib/format";

// description/price/type: a product's defaults, to prefill a job card line (still editable there).
export type Option = { id: string; label: string; description?: string | null; price?: number | null; type?: string; comment?: string | null; jobCardComment?: string | null };

// PostgREST filter strings break on commas/brackets; keep search text to safe characters.
const clean = (q: string) => q.replace(/[^\p{L}\p{N} '\-]/gu, " ").trim().slice(0, 40);

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}

/** Vehicles by rego, make/model, owner's name or phone. Top 15, so pages never ship the whole fleet. */
export async function searchVehicles(query: string): Promise<Option[]> {
  const q = clean(query);
  if (!q) return [];
  const supabase = await staffClient();
  const digits = q.replace(/\D/g, "");
  const rego = q.toUpperCase().replace(/\s/g, "");

  const owners = supabase
    .from("customers")
    .select("id")
    .or(
      [`first_name.ilike.%${q}%`, `last_name.ilike.%${q}%`, `company_name.ilike.%${q}%`,
       ...(digits.length >= 4 ? [`mobile_digits.like.%${digits}%`, `phone_digits.like.%${digits}%`] : [])].join(","),
    )
    .limit(15);
  const [byRego, byOwner] = await Promise.all([
    supabase.from("vehicles").select("id, rego, make, model, customers(first_name, last_name, company_name)")
      .or(`rego.ilike.%${rego}%,make.ilike.%${q}%,model.ilike.%${q}%`).order("rego").limit(15),
    owners,
  ]);
  if (byRego.error) throw byRego.error;
  if (byOwner.error) throw byOwner.error;

  let rows = byRego.data;
  const ownerIds = byOwner.data.map((c) => c.id);
  if (ownerIds.length) {
    const more = await supabase.from("vehicles").select("id, rego, make, model, customers(first_name, last_name, company_name)")
      .in("customer_id", ownerIds).limit(15);
    if (more.error) throw more.error;
    rows = [...rows, ...more.data.filter((v) => !rows.some((r) => r.id === v.id))];
  }
  return rows.slice(0, 15).map((v) => ({
    id: v.id,
    label: [vehicleName(v), customerName(v.customers)].filter(Boolean).join(" — "),
  }));
}

/** Customers by name, phone or email. Top 15. */
export async function searchCustomers(query: string): Promise<Option[]> {
  const q = clean(query);
  if (!q) return [];
  const supabase = await staffClient();
  const digits = q.replace(/\D/g, "");
  const { data, error } = await supabase
    .from("customers")
    .select("id, first_name, last_name, company_name, mobile, suburb")
    .or([`search_name.ilike.%${q.toLowerCase()}%`,
         ...(digits.length >= 4 ? [`mobile_digits.like.%${digits}%`, `phone_digits.like.%${digits}%`] : [])].join(","))
    .order("search_name")
    .limit(15);
  if (error) throw error;
  return data.map((c) => ({ id: c.id, label: [customerName(c), c.mobile, c.suburb].filter(Boolean).join(" · ") }));
}

/** Active products by item code or description. Top 20. */
export async function searchProducts(query: string): Promise<Option[]> {
  const q = clean(query);
  if (!q) return [];
  const supabase = await staffClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, item_code, description, retail_price, product_type, comment, job_card_comment")
    .eq("active", true)
    .or(`item_code.ilike.%${q}%,description.ilike.%${q}%`)
    .order("item_code")
    .limit(20);
  if (error) throw error;
  return data.map((p) => ({
    id: p.id,
    label: `${p.item_code} — ${p.description ?? ""}${p.retail_price !== null ? ` (${money(p.retail_price)})` : ""}`,
    description: p.description,
    price: p.retail_price === null ? null : Number(p.retail_price),
    type: p.product_type,
    comment: p.comment,
    jobCardComment: p.job_card_comment,
  }));
}
