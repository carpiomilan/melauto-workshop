"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { UUID } from "@/lib/format";
import { CONFLICT_MESSAGE, failed, type FormState } from "@/lib/form-state";
import { JOB_STATUSES, LINE_TYPES } from "./statuses";

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;

/**
 * Saves the job card details. Conflict-safe: only writes if the job hasn't changed since
 * the form was opened (hidden `updated_at`), unless the user chose "Save mine anyway".
 */
export async function updateJob(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad job");
  const status = String(formData.get("job_status") ?? "");
  if (!JOB_STATUSES.some(([s]) => s === status)) return failed(prev, formData, "Pick a status.");
  const odoRaw = text(formData, "odometer");
  const odometer = odoRaw === null ? null : Number(odoRaw.replace(/\D/g, ""));
  if (odometer !== null && (!Number.isInteger(odometer) || odometer > 2_000_000)) {
    return failed(prev, formData, "Check the odometer.");
  }

  const supabase = await staffClient();
  let query = supabase
    .from("invoices")
    .update({
      job_status: status,
      description: text(formData, "description"),
      job_card_notes: text(formData, "job_card_notes"),
      odometer,
    })
    .eq("id", id);
  if (formData.get("force") !== "1") query = query.eq("updated_at", String(formData.get("updated_at")));
  const { data, error } = await query.select("id");
  if (error) return failed(prev, formData, "Couldn't save. Try again.");
  if (data.length === 0) return failed(prev, formData, CONFLICT_MESSAGE, true);
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  redirect(`/jobs/${id}?saved=1`);
}

// ponytail: placeholder GST maths for the prototype, matching how the shop prices (GST
// included): line GST = 1/11 of the line total, in whole cents, unless the product is
// GST-free. Ex-GST invoices add 10%. B4b owns the real rules and finalising.
/** Returns a message instead of throwing, so the job card can show it and keep the form. */
export async function addLine(invoiceId: string, formData: FormData): Promise<{ error?: string }> {
  if (!UUID.test(invoiceId)) throw new Error("Bad job");
  const productId = String(formData.get("product_id") ?? "");
  if (productId && !UUID.test(productId)) return { error: "Pick the product again." };
  const qty = Number(formData.get("quantity"));
  if (!(qty > 0 && qty <= 10_000)) return { error: "Check the quantity." };
  const lineType = LINE_TYPES.find((t) => t === formData.get("line_type")) ?? "part";

  const supabase = await staffClient();
  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("price_includes_tax")
    .eq("id", invoiceId)
    .single();
  if (invoiceError) throw invoiceError;
  let product: { item_code: string; description: string | null; product_type: string; retail_price: number | null; gst_free: boolean } | null = null;
  if (productId) {
    const { data, error } = await supabase
      .from("products")
      .select("item_code, description, product_type, retail_price, gst_free")
      .eq("id", productId)
      .single();
    if (error) throw error;
    product = data;
  }

  const priceRaw = text(formData, "unit_price");
  const unitPrice = priceRaw === null ? Number(product?.retail_price ?? NaN) : Number(priceRaw);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return { error: "Enter a price (numbers only)." };
  const description = text(formData, "description") ?? product?.description ?? null;
  if (!description) return { error: "Enter a description, or pick a product." };

  const unitCents = Math.round(unitPrice * 100);
  const priceCents = Math.round(qty * unitCents); // qty x the price as entered
  const gstFree = product?.gst_free ?? false;
  // Stored line: amount the customer pays (inc GST), ex-GST subtotal and GST.
  const [subtotalCents, gstCents] = invoice.price_includes_tax
    ? [priceCents - (gstFree ? 0 : Math.round(priceCents / 11)), gstFree ? 0 : Math.round(priceCents / 11)]
    : [priceCents, gstFree ? 0 : Math.round(priceCents / 10)];
  const amountCents = subtotalCents + gstCents;

  const { data: last } = await supabase
    .from("invoice_lines")
    .select("line_no")
    .eq("invoice_id", invoiceId)
    .order("line_no", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("invoice_lines").insert({
    invoice_id: invoiceId,
    line_no: (last?.line_no ?? 0) + 1,
    product_id: productId || null,
    line_type: product?.product_type ?? lineType,
    item_code: product?.item_code ?? null,
    description,
    quantity: qty,
    unit_price: unitCents / 100,
    unit_gst: null,
    line_subtotal: subtotalCents / 100,
    line_gst: gstCents / 100,
    line_amount: amountCents / 100,
  });
  if (error) return { error: /finalised/i.test(error.message) ? "This invoice is finalised and can't be changed." : "Couldn't add the line. Try again." };
  revalidatePath(`/jobs/${invoiceId}`);
  return {};
}

export async function deleteLine(invoiceId: string, lineId: string) {
  if (!UUID.test(invoiceId) || !UUID.test(lineId)) throw new Error("Bad line");
  const supabase = await staffClient();
  const { error } = await supabase.from("invoice_lines").delete().eq("id", lineId).eq("invoice_id", invoiceId);
  if (error) throw error;
  revalidatePath(`/jobs/${invoiceId}`);
}
