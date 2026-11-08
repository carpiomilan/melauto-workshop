// GST for a new job card line, in whole cents. Used only when a line is added; the
// database then sums the stored line values at finalise and never recomputes them.
//
// The shop prices GST-inclusive: the line total is what the customer pays and its GST is
// 1/11 of it, rounded to the cent per line (as WS stored it). Ex-GST invoices add 10%.
// GST-free products carry no GST. Check: node scripts/check-gst.mjs

export type LineMoney = { subtotalCents: number; gstCents: number; amountCents: number };

export function lineMoney(quantity: number, unitPrice: number, includesTax: boolean, gstFree: boolean): LineMoney {
  const priceCents = Math.round(quantity * Math.round(unitPrice * 100)); // qty x the price as entered
  if (includesTax) {
    const gstCents = gstFree ? 0 : Math.round(priceCents / 11);
    return { subtotalCents: priceCents - gstCents, gstCents, amountCents: priceCents };
  }
  const gstCents = gstFree ? 0 : Math.round(priceCents / 10);
  return { subtotalCents: priceCents, gstCents, amountCents: priceCents + gstCents };
}
