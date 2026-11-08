// Builds the Xero invoice / credit note body from our stored values. Pure, so it can be
// checked without Xero: node scripts/check-xero.mjs
//
// Lines go across as stored: quantity, unit price and our GST (TaxAmount), so Xero never
// works GST out its own way. Account code by line type (xero_settings "account.<type>",
// else "account.default"); tax type by whether the line carries GST.

export type XeroSettings = Record<string, string>;
export type SyncDoc = {
  doc_type: string;
  invoice_number: string | null;
  post_date: string | null;
  price_includes_tax: boolean;
  reference: string | null;
};
export type SyncLine = {
  line_type: string | null;
  item_code: string | null;
  description: string | null;
  quantity: number;
  unit_price: number;
  line_gst: number | null;
};

export function setting(s: XeroSettings, key: string): string {
  const v = s[key]?.trim();
  if (!v) throw new Error(`Xero setting "${key}" is missing.`);
  return v;
}

export function xeroDocument(doc: SyncDoc, lines: SyncLine[], s: XeroSettings, contactId: string) {
  const credit = doc.doc_type === "credit_note";
  if (!doc.invoice_number || !doc.post_date) throw new Error("Not finalised (no number or date).");
  if (!lines.length) throw new Error("No lines.");
  return {
    Type: credit ? "ACCRECCREDIT" : "ACCREC",
    Contact: { ContactID: contactId },
    ...(credit ? { CreditNoteNumber: doc.invoice_number } : { InvoiceNumber: doc.invoice_number, DueDate: doc.post_date }),
    ...(doc.reference ? { Reference: doc.reference } : {}),
    Date: doc.post_date,
    LineAmountTypes: doc.price_includes_tax ? "Inclusive" : "Exclusive",
    Status: "DRAFT", // authorised only after Xero's total matches ours
    LineItems: lines.map((l) => ({
      Description: (l.description || l.item_code || "Item").slice(0, 4000),
      Quantity: Number(l.quantity),
      UnitAmount: Number(l.unit_price),
      AccountCode: s[`account.${l.line_type}`]?.trim() || setting(s, "account.default"),
      TaxType: Number(l.line_gst ?? 0) === 0 ? setting(s, "tax.gst_free") : setting(s, "tax.gst"),
      TaxAmount: Number(l.line_gst ?? 0),
    })),
  };
}

export const cents = (n: number | string) => Math.round(Number(n) * 100);
