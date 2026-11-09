"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { UUID } from "@/lib/format";
import { CONFLICT_MESSAGE, failed, type FormState } from "@/lib/form-state";

const TYPES = ["part", "labour", "consumable", "accessory", "tyre", "sublet"] as const;

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
const money = (fd: FormData, k: string, dp: number) => {
  const raw = String(fd.get(k) ?? "").replace(/[$,\s]/g, "");
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n < 1_000_000 ? Math.round(n * 10 ** dp) / 10 ** dp : NaN;
};

/** A product's defaults. Changing them never changes lines already on job cards or invoices. */
function parse(fd: FormData) {
  const item_code = text(fd, "item_code")?.toUpperCase().slice(0, 40);
  if (!item_code) return { error: "Enter an item code." };
  const product_type = TYPES.find((t) => t === fd.get("product_type"));
  if (!product_type) return { error: "Pick a type." };
  const retail_price = money(fd, "retail_price", 2);
  const cost = money(fd, "cost", 4);
  if (Number.isNaN(retail_price)) return { error: "Check the price (numbers only)." };
  if (Number.isNaN(cost)) return { error: "Check the cost (numbers only)." };
  return {
    row: {
      item_code, product_type, retail_price, cost,
      description: text(fd, "description")?.slice(0, 500) ?? null,
      brand: text(fd, "brand")?.slice(0, 80) ?? null,
      comment: text(fd, "comment")?.slice(0, 4000) ?? null,
      job_card_comment: text(fd, "job_card_comment")?.slice(0, 4000) ?? null,
      gst_free: fd.get("gst_free") === "on",
      active: fd.get("active") === "on",
    },
  };
}

const dbError = (e: { code?: string }) => (e.code === "23505" ? "That item code is already used by another product." : "Couldn't save. Try again.");

export async function createProduct(prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parse(formData);
  if (!parsed.row) return failed(prev, formData, parsed.error!);
  const supabase = await staffClient();
  const { data, error } = await supabase.from("products").insert(parsed.row).select("id").single();
  if (error) return failed(prev, formData, dbError(error));
  revalidatePath("/products");
  redirect(`/products/${data.id}?saved=1`);
}

/** Conflict-safe like the other edit forms (hidden updated_at, "Save mine anyway"). */
export async function updateProduct(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad product");
  const parsed = parse(formData);
  if (!parsed.row) return failed(prev, formData, parsed.error!);
  const supabase = await staffClient();
  let q = supabase.from("products").update(parsed.row).eq("id", id);
  if (formData.get("force") !== "1") q = q.eq("updated_at", String(formData.get("updated_at")));
  const { data, error } = await q.select("id");
  if (error) return failed(prev, formData, dbError(error));
  if (data.length === 0) return failed(prev, formData, CONFLICT_MESSAGE, true);
  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  redirect(`/products/${id}?saved=1`);
}
