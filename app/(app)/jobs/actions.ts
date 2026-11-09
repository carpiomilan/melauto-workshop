"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { devModeUntil } from "@/lib/dev-mode";
import { pdfOfPage } from "@/lib/pdf";
import { sendEmail } from "@/lib/email";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { DATE, UUID } from "@/lib/format";
import { CONFLICT_MESSAGE, failed, type FormState } from "@/lib/form-state";
import { lineMoney } from "@/lib/gst";
import { todayISO } from "@/lib/time";
import { syncXero } from "@/lib/xero";
import { JOB_STATUSES, LINE_TYPES, PAYMENT_METHODS } from "./statuses";

async function staffClient() {
  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  return supabase;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;

/** Sends whatever is waiting to Xero after the response has gone (does nothing until connected). */
const sendToXero = () => after(() => syncXero().catch((e) => console.error("Xero sync", e)));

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
      notes: text(formData, "notes"),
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

/** Returns a message instead of throwing, so the job card can show it and keep the form. */
export async function addLine(invoiceId: string, formData: FormData): Promise<{ error?: string }> {
  if (!UUID.test(invoiceId)) throw new Error("Bad job");
  const productId = String(formData.get("product_id") ?? "");
  if (productId && !UUID.test(productId)) return { error: "Pick the product again." };
  const qty = Number(formData.get("quantity"));
  if (!(qty > 0 && qty <= 10_000)) return { error: "Check the quantity." };
  const chosenType = LINE_TYPES.find((t) => t === formData.get("line_type"));

  const supabase = await staffClient();
  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("price_includes_tax")
    .eq("id", invoiceId)
    .single();
  if (invoiceError) throw invoiceError;
  let product: { item_code: string; description: string | null; product_type: string; retail_price: number | null; gst_free: boolean; cost: number | null; comment: string | null; job_card_comment: string | null } | null = null;
  if (productId) {
    const { data, error } = await supabase
      .from("products")
      .select("item_code, description, product_type, retail_price, gst_free, cost, comment, job_card_comment")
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

  // Stored line: amount the customer pays, ex-GST subtotal and GST (lib/gst.ts).
  const { subtotalCents, gstCents, amountCents } = lineMoney(qty, unitPrice, invoice.price_includes_tax, product?.gst_free ?? false);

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
    line_type: chosenType ?? product?.product_type ?? "part", // prefilled from the product, can be changed
    item_code: product?.item_code ?? null,
    description,
    quantity: qty,
    unit_price: Math.round(unitPrice * 100) / 100,
    unit_gst: null,
    unit_cost: product?.cost ?? null, // ex GST, for profit on the sales report
    // Prefilled from the product in the form (editable); the product's own if the field wasn't sent.
    comment: formData.has("comment") ? text(formData, "comment")?.slice(0, 4000) ?? null : product?.comment ?? null,
    job_card_comment: formData.has("job_card_comment") ? text(formData, "job_card_comment")?.slice(0, 4000) ?? null : product?.job_card_comment ?? null,
    line_subtotal: subtotalCents / 100,
    line_gst: gstCents / 100,
    line_amount: amountCents / 100,
  });
  if (error) return { error: /finalised/i.test(error.message) ? "This invoice is finalised and can't be changed." : "Couldn't add the line. Try again." };
  revalidatePath(`/jobs/${invoiceId}`);
  return {};
}

/**
 * Changes a line's description, quantity or unit price on this job card only (the product's
 * defaults stay as they are). GST is worked out again from the new price (lib/gst.ts), keeping
 * the line GST-free if its product is, or if it was. Refuses if the line changed on another
 * device since it was opened. The database refuses lines on finalised or voided documents.
 */
export async function updateLine(invoiceId: string, lineId: string, formData: FormData): Promise<{ error?: string }> {
  if (!UUID.test(invoiceId) || !UUID.test(lineId)) throw new Error("Bad line");
  const description = text(formData, "description");
  if (!description) return { error: "Enter a description." };
  const qty = Number(formData.get("quantity"));
  if (!(qty > 0 && qty <= 10_000)) return { error: "Check the quantity." };
  const unitPrice = Number(String(formData.get("unit_price") ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || String(formData.get("unit_price") ?? "").trim() === "") return { error: "Enter a price (numbers only)." };

  const supabase = await staffClient();
  const { data: line, error: lineError } = await supabase
    .from("invoice_lines")
    .select("line_gst, line_amount, products(gst_free), invoices(price_includes_tax)")
    .eq("id", lineId)
    .eq("invoice_id", invoiceId)
    .single();
  if (lineError) return { error: "Couldn't find that line. Reload the page." };
  const gstFree = line.products ? line.products.gst_free : Number(line.line_gst) === 0 && Number(line.line_amount) !== 0;
  const { subtotalCents, gstCents, amountCents } = lineMoney(qty, unitPrice, line.invoices?.price_includes_tax ?? true, gstFree);

  const { data, error } = await supabase
    .from("invoice_lines")
    .update({
      description: description.slice(0, 500),
      comment: text(formData, "comment")?.slice(0, 4000) ?? null,
      job_card_comment: text(formData, "job_card_comment")?.slice(0, 4000) ?? null,
      quantity: qty,
      unit_price: Math.round(unitPrice * 100) / 100,
      line_subtotal: subtotalCents / 100,
      line_gst: gstCents / 100,
      line_amount: amountCents / 100,
    })
    .eq("id", lineId)
    .eq("updated_at", String(formData.get("updated_at")))
    .select("id");
  if (error) return { error: /finalised|voided/i.test(error.message) ? "This document is locked and can't be changed." : "Couldn't save the line. Try again." };
  if (data.length === 0) return { error: "This line was changed on another device. Reload the page and try again." };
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

// Messages raised by the database rules (migration …091804_invoicing) are written for staff.
const dbMessage = (e: { code?: string; message: string }, fallback: string) =>
  e.code === "P0001" || (e.code === "42501" && !/row-level security/.test(e.message)) ? e.message : fallback;

/**
 * Finalises a job card into an invoice. The database works out the totals, number and
 * date; this only checks the lines are the ones the user was looking at.
 */
export async function finaliseJob(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad job");
  const supabase = await staffClient();
  const { data: lines, error: linesError } = await supabase.from("invoice_lines").select("line_amount").eq("invoice_id", id);
  if (linesError) return failed(prev, formData, "Couldn't finalise. Try again.");
  const totalCents = lines.reduce((s, l) => s + Math.round(Number(l.line_amount) * 100), 0);
  if (String(totalCents) !== formData.get("expected_total_cents")) {
    return failed(prev, formData, "The lines changed since you opened this job card. Reload, check them, then finalise again.");
  }
  const { data, error } = await supabase
    .from("invoices")
    .update({ finalised_at: new Date().toISOString() })
    .eq("id", id)
    .is("finalised_at", null)
    .select("id");
  if (error) return failed(prev, formData, dbMessage(error, "Couldn't finalise. Try again."));
  if (data.length === 0) return failed(prev, formData, "This job card is already finalised. Reload to see the invoice.");
  sendToXero();
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  redirect(`/jobs/${id}`);
}

/** Records a payment (or a refund, as a negative amount). The database adjusts the balance. */
export async function recordPayment(invoiceId: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(invoiceId)) throw new Error("Bad invoice");
  const raw = String(formData.get("amount") ?? "").replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw) || Number(raw) === 0) return failed(prev, formData, "Enter the amount, e.g. 120.50 (a refund is negative).");
  const method = PAYMENT_METHODS.find(([m]) => m === formData.get("method"))?.[0];
  if (!method) return failed(prev, formData, "Pick how they paid.");
  const paidOn = String(formData.get("paid_on") ?? "");
  if (!DATE.test(paidOn) || paidOn > todayISO()) return failed(prev, formData, "Check the date (it can't be in the future).");

  const { supabase, staff } = await requireStaff();
  if (!staff) throw new Error("Not staff");
  const { error } = await supabase.from("payments").insert({
    invoice_id: invoiceId,
    amount: Number(raw),
    method,
    paid_on: paidOn,
    reference: text(formData, "reference")?.slice(0, 80) ?? null,
    created_by: staff.id,
  });
  if (error) {
    const msg = /row-level security/.test(error.message) ? "Only advisors and admins can record payments." : dbMessage(error, "Couldn't record the payment. Try again.");
    return failed(prev, formData, msg);
  }
  sendToXero();
  revalidatePath(`/jobs/${invoiceId}`);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  return { n: prev.n + 1, ok: Number(raw) < 0 ? "Refund recorded." : "Payment recorded." };
}

/** Admins only (RLS). For a payment entered by mistake. */
export async function deletePayment(invoiceId: string, paymentId: string) {
  if (!UUID.test(invoiceId) || !UUID.test(paymentId)) throw new Error("Bad payment");
  const supabase = await staffClient();
  const { error } = await supabase.from("payments").delete().eq("id", paymentId).eq("invoice_id", invoiceId);
  if (error) throw new Error(dbMessage(error, "Couldn't remove the payment."));
  revalidatePath(`/jobs/${invoiceId}`);
  revalidatePath("/jobs");
}

/** Voids a fresh, unpaid invoice made in this app. The database decides if it's allowed. */
export async function voidInvoice(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad invoice");
  const reason = text(formData, "void_reason");
  if (!reason) return failed(prev, formData, "Give a reason for voiding.");
  const supabase = await staffClient();
  const { data, error } = await supabase
    .from("invoices")
    .update({ voided: true, void_reason: reason.slice(0, 200) })
    .eq("id", id)
    .eq("voided", false)
    .select("id");
  if (error) return failed(prev, formData, dbMessage(error, "Couldn't void the invoice. Try again."));
  if (data.length === 0) return failed(prev, formData, "This is already voided. Reload to see it.");
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  if (formData.get("then") === "copy") redirect(`/jobs/${await copyDocument(supabase, id)}`);
  redirect(`/jobs/${id}`);
}

/**
 * New open job card with the same customer, vehicle, notes and lines (stored amounts and
 * costs copied as they were) as an existing document. Used after voiding a fresh invoice,
 * so it can be fixed and finalised again under a new number.
 */
async function copyDocument(supabase: Awaited<ReturnType<typeof staffClient>>, id: string): Promise<string> {
  const { data: src, error } = await supabase
    .from("invoices")
    .select("customer_id, vehicle_id, description, notes, job_card_notes, odometer, customer_order_number, price_includes_tax, invoice_lines(*)")
    .eq("id", id)
    .single();
  if (error) throw error;
  const { data: copy, error: insertError } = await supabase
    .from("invoices")
    .insert({
      doc_type: "invoice", customer_id: src.customer_id, vehicle_id: src.vehicle_id, description: src.description,
      notes: src.notes, job_card_notes: src.job_card_notes, odometer: src.odometer,
      customer_order_number: src.customer_order_number, price_includes_tax: src.price_includes_tax,
    })
    .select("id")
    .single();
  if (insertError) throw insertError;
  const lines = [...src.invoice_lines].sort((a, b) => a.line_no - b.line_no);
  if (lines.length) {
    const { error: linesError } = await supabase.from("invoice_lines").insert(
      lines.map((l, i) => ({
        invoice_id: copy.id, line_no: i + 1, product_id: l.product_id, line_type: l.line_type, item_code: l.item_code,
        description: l.description, comment: l.comment, job_card_comment: l.job_card_comment,
        quantity: l.quantity, unit_price: l.unit_price, unit_gst: l.unit_gst, unit_cost: l.unit_cost,
        line_subtotal: l.line_subtotal, line_gst: l.line_gst, line_amount: l.line_amount,
      })),
    );
    if (linesError) throw linesError;
  }
  revalidatePath("/jobs");
  return copy.id;
}

/** Copies a voided invoice into a new job card (if "Void and copy" was interrupted, or to redo it later). */
export async function copyToNewJob(id: string) {
  if (!UUID.test(id)) throw new Error("Bad invoice");
  const supabase = await staffClient();
  redirect(`/jobs/${await copyDocument(supabase, id)}`);
}

/**
 * Starts a credit note (adjustment note) for a finalised invoice, copying its lines with
 * their stored amounts. Staff remove what isn't being credited, or add a goodwill line,
 * then finalise it.
 */
export async function createCreditNote(invoiceId: string) {
  if (!UUID.test(invoiceId)) throw new Error("Bad invoice");
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") throw new Error("Only advisors and admins can issue credit notes.");
  const { data: inv, error } = await supabase
    .from("invoices")
    .select("doc_type, invoice_number, customer_id, vehicle_id, price_includes_tax, finalised_at, voided, invoice_lines(*)")
    .eq("id", invoiceId)
    .single();
  if (error) throw error;
  if (inv.doc_type !== "invoice" || !inv.finalised_at || inv.voided) throw new Error("Only a finalised invoice that isn't voided can be credited.");

  const { data: cn, error: insertError } = await supabase
    .from("invoices")
    .insert({
      doc_type: "credit_note",
      credit_note_for_id: invoiceId,
      customer_id: inv.customer_id,
      vehicle_id: inv.vehicle_id,
      price_includes_tax: inv.price_includes_tax,
      description: `Credit for invoice ${inv.invoice_number}`,
    })
    .select("id")
    .single();
  if (insertError) throw insertError;
  const lines = [...inv.invoice_lines].sort((a, b) => a.line_no - b.line_no);
  if (lines.length) {
    const { error: linesError } = await supabase.from("invoice_lines").insert(
      lines.map((l, i) => ({
        invoice_id: cn.id, line_no: i + 1, product_id: l.product_id, line_type: l.line_type, item_code: l.item_code,
        description: l.description, comment: l.comment, job_card_comment: l.job_card_comment,
        quantity: l.quantity, unit_price: l.unit_price, unit_gst: l.unit_gst, unit_cost: l.unit_cost,
        line_subtotal: l.line_subtotal, line_gst: l.line_gst, line_amount: l.line_amount,
      })),
    );
    if (linesError) throw linesError;
  }
  revalidatePath(`/jobs/${invoiceId}`);
  redirect(`/jobs/${cn.id}`);
}

/** Turns an open quote into a job card, keeping its number and lines. Any staff. */
export async function convertQuote(id: string) {
  if (!UUID.test(id)) throw new Error("Bad quote");
  const supabase = await staffClient();
  const { data, error } = await supabase
    .from("invoices")
    .update({ doc_type: "invoice", job_status: "booked" })
    .eq("id", id)
    .eq("doc_type", "quote")
    .is("finalised_at", null)
    .eq("voided", false)
    .select("id");
  if (error) throw new Error(dbMessage(error, "Couldn't turn the quote into a job card."));
  if (data.length === 0) throw new Error("This quote has already been changed. Reload to see it.");
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  redirect(`/jobs/${id}`);
}

/**
 * Starts a job card (doc_type invoice) or a quote without a booking: walk-ins, counter sales,
 * phone quotes. The customer defaults to the vehicle's owner. Credit notes are made from the
 * invoice they credit (createCreditNote), not here.
 */
export async function createDocument(prev: FormState, formData: FormData): Promise<FormState> {
  const docType = formData.get("doc_type") === "quote" ? "quote" : "invoice";
  const vehicleId = String(formData.get("vehicle_id") ?? "");
  let customerId = String(formData.get("customer_id") ?? "");
  if ((vehicleId && !UUID.test(vehicleId)) || (customerId && !UUID.test(customerId))) return failed(prev, formData, "Pick the vehicle or customer again.");

  const supabase = await staffClient();
  let odometer: number | null = null;
  if (vehicleId) {
    const { data: v, error } = await supabase.from("vehicles").select("customer_id, odometer").eq("id", vehicleId).single();
    if (error) return failed(prev, formData, "Couldn't find that vehicle. Pick it again.");
    customerId ||= v.customer_id ?? "";
    odometer = v.odometer;
  }
  if (!customerId) return failed(prev, formData, "Pick a customer or a vehicle.");

  const { data, error } = await supabase
    .from("invoices")
    .insert({
      doc_type: docType,
      customer_id: customerId,
      vehicle_id: vehicleId || null,
      description: text(formData, "description"),
      odometer,
      price_includes_tax: true, // the shop prices GST-inclusive
    })
    .select("id")
    .single();
  if (error) return failed(prev, formData, dbMessage(error, "Couldn't create it. Try again."));
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  redirect(`/jobs/${data.id}`);
}

/** Turns an open job card back into a quote (same number and lines). Not if it holds a deposit. */
export async function convertToQuote(id: string) {
  if (!UUID.test(id)) throw new Error("Bad job card");
  const supabase = await staffClient();
  const { count, error: payError } = await supabase.from("payments").select("id", { count: "exact", head: true }).eq("invoice_id", id);
  if (payError) throw payError;
  if (count) throw new Error("This job card holds a deposit. Refund it first, then turn it into a quote.");
  const { data, error } = await supabase
    .from("invoices")
    .update({ doc_type: "quote" })
    .eq("id", id)
    .eq("doc_type", "invoice")
    .is("finalised_at", null)
    .eq("voided", false)
    .select("id");
  if (error) throw new Error(dbMessage(error, "Couldn't turn the job card into a quote."));
  if (data.length === 0) throw new Error("This job card has already been changed. Reload to see it.");
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  redirect(`/jobs/${id}`);
}

/**
 * Before go-live only, in developer mode: permanently deletes a test document made in this
 * app (admins). The database function decides if it's allowed and switches itself off once
 * the cutover date is set.
 */
export async function deleteTestDocument(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad document");
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin") return failed(prev, formData, "Only admins can delete test documents.");
  if (!(await devModeUntil())) return failed(prev, formData, "Developer mode has ended. Turn it on again under My account.");
  const { error } = await supabase.rpc("delete_test_document", { doc: id });
  if (error) return failed(prev, formData, dbMessage(error, "Couldn't delete it. Try again."));
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  redirect("/jobs");
}

/** Sets the vehicle's next service (date and/or km) from its job card or invoice. It's vehicle data, so finalised invoices allow it too. */
export async function setNextService(jobId: string, vehicleId: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(jobId) || !UUID.test(vehicleId)) throw new Error("Bad vehicle");
  const date = String(formData.get("next_service") ?? "").trim();
  const kmRaw = String(formData.get("next_service_km") ?? "").replace(/\D/g, "");
  if (date && !DATE.test(date)) return failed(prev, formData, "Check the date.");
  const km = kmRaw ? Number(kmRaw) : null;
  if (km !== null && km > 2_000_000) return failed(prev, formData, "Check the km.");
  const supabase = await staffClient();
  const { error } = await supabase.from("vehicles").update({ next_service: date || null, next_service_km: km }).eq("id", vehicleId);
  if (error) return failed(prev, formData, "Couldn't save. Try again.");
  revalidatePath(`/jobs/${jobId}`);
  revalidatePath(`/vehicles/${vehicleId}`);
  return { n: prev.n + 1, ok: "Next service saved." };
}

/**
 * Emails the invoice / credit note / quote / estimate to the customer as a PDF of its print
 * page (advisors and admins). From "<business> <invoices@mail.melautocare.com.au>", replies
 * go to the branch's email.
 */
export async function emailDocument(id: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (!UUID.test(id)) throw new Error("Bad document");
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") return failed(prev, formData, "Only advisors and admins can email documents.");
  const to = String(formData.get("to") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return failed(prev, formData, "Enter the customer's email address.");
  const note = text(formData, "message")?.slice(0, 2000) ?? null;

  const { data: d, error } = await supabase
    .from("invoices")
    .select("doc_type, invoice_number, job_card_number, finalised_at, voided, total, balance_due, customers(first_name, company_name), vehicles(rego), locations(business_name, phone, email)")
    .eq("id", id)
    .single();
  if (error) return failed(prev, formData, "Couldn't find it. Reload the page.");
  if (d.voided) return failed(prev, formData, "A voided document can't be emailed.");
  const open = !d.finalised_at;
  const kind = d.doc_type === "quote" ? "Quote" : d.doc_type === "credit_note" ? "Adjustment note" : open ? "Estimate" : "Tax invoice";
  const number = (open ? d.job_card_number : d.invoice_number) ?? "";
  const biz = d.locations!;

  let pdf: Buffer;
  try {
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
    pdf = await pdfOfPage(`${origin}/invoices/${id}/print`, (await cookies()).getAll());
  } catch (e) {
    console.error("PDF", e);
    return failed(prev, formData, "Couldn't make the PDF. Try again, or print it and attach it yourself.");
  }

  const raw = d.customers?.first_name?.trim().split(/\s+/)[0];
  const first = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : d.customers?.company_name ?? "";
  const dollars = (n: number) => `$${Number(n).toFixed(2)}`;
  const body = [
    `Hi${first ? ` ${first}` : ""},`,
    "",
    `Please find attached your ${kind.toLowerCase()} ${number}${d.vehicles?.rego ? ` for ${d.vehicles.rego}` : ""}.`,
    ...(!open && d.doc_type === "invoice"
      ? [`Total ${dollars(d.total)}${Number(d.balance_due) > 0 ? `, balance due ${dollars(d.balance_due)}` : ", paid in full"}.`]
      : []),
    ...(note ? ["", note] : []),
    "",
    "Thanks,",
    biz.business_name,
    ...(biz.phone ? [biz.phone] : []),
  ].join("\n");
  try {
    await sendEmail({
      fromName: biz.business_name, to, replyTo: biz.email, subject: `${kind} ${number} from ${biz.business_name}`, text: body,
      attachment: { filename: `${kind} ${number} - ${biz.business_name}.pdf`, content: pdf },
    });
  } catch (e) {
    return failed(prev, formData, e instanceof Error ? e.message : "Email not sent. Try again.");
  }
  return { n: prev.n + 1, ok: `Sent to ${to}.` };
}
