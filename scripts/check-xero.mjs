// Self-check for lib/xero-doc.ts (what we send Xero). Run: node scripts/check-xero.mjs
import assert from "node:assert/strict";
import { xeroDocument } from "../lib/xero-doc.ts";

const s = { "account.default": "200", "account.freight": "209", "tax.gst": "OUTPUT", "tax.gst_free": "EXEMPTOUTPUT" };
const doc = { doc_type: "invoice", invoice_number: "55566", post_date: "2026-12-01", price_includes_tax: true, reference: "ABC123" };
const lines = [
  { line_type: "labour", item_code: null, description: "Service", quantity: 1.5, unit_price: 154, line_gst: 21 },
  { line_type: "freight", item_code: "FRT", description: null, quantity: 1, unit_price: 22, line_gst: 2 },
  { line_type: "part", item_code: "X1", description: "GST-free part", quantity: 2, unit_price: 25, line_gst: 0 },
];

const inv = xeroDocument(doc, lines, s, "contact-1");
assert.equal(inv.Type, "ACCREC");
assert.equal(inv.InvoiceNumber, "55566");
assert.equal(inv.DueDate, "2026-12-01");
assert.equal(inv.Status, "DRAFT");
assert.equal(inv.LineAmountTypes, "Inclusive");
assert.equal(inv.Reference, "ABC123");
assert.deepEqual(inv.LineItems.map((l) => [l.AccountCode, l.TaxType, l.TaxAmount]), [
  ["200", "OUTPUT", 21], ["209", "OUTPUT", 2], ["200", "EXEMPTOUTPUT", 0],
]);
assert.equal(inv.LineItems[1].Description, "FRT"); // falls back to the item code

const cn = xeroDocument({ ...doc, doc_type: "credit_note", reference: "Invoice 55566" }, lines, s, "contact-1");
assert.equal(cn.Type, "ACCRECCREDIT");
assert.equal(cn.CreditNoteNumber, "55566");
assert.equal(cn.InvoiceNumber, undefined);
assert.equal(cn.DueDate, undefined);

assert.equal(xeroDocument({ ...doc, price_includes_tax: false }, lines, s, "c").LineAmountTypes, "Exclusive");
assert.throws(() => xeroDocument(doc, lines, { ...s, "tax.gst": "" }, "c"), /tax\.gst/);
assert.throws(() => xeroDocument({ ...doc, invoice_number: null }, lines, s, "c"), /finalised/);
assert.throws(() => xeroDocument(doc, [], s, "c"), /No lines/);
console.log("xero-doc ok");
