// Self-check for lib/gst.ts. Run: node scripts/check-gst.mjs (Node 23+ loads .ts directly)
import assert from "node:assert/strict";
import { lineMoney } from "../lib/gst.ts";

const eq = (args, want) => assert.deepEqual(lineMoney(...args), want, JSON.stringify(args));

// GST-inclusive (how the shop prices)
eq([1, 110, true, false], { subtotalCents: 10000, gstCents: 1000, amountCents: 11000 });
eq([1.5, 154, true, false], { subtotalCents: 21000, gstCents: 2100, amountCents: 23100 }); // seed labour line
eq([5, 15.4, true, false], { subtotalCents: 7000, gstCents: 700, amountCents: 7700 }); // 15.40 * 5 without float drift
eq([1, 24.2, true, false], { subtotalCents: 2200, gstCents: 220, amountCents: 2420 });
eq([1, 10, true, false], { subtotalCents: 909, gstCents: 91, amountCents: 1000 }); // 90.9c rounds to 91c
eq([3, 0.33, true, false], { subtotalCents: 90, gstCents: 9, amountCents: 99 });
eq([1, 50, true, true], { subtotalCents: 5000, gstCents: 0, amountCents: 5000 }); // GST-free
eq([1, 0, true, false], { subtotalCents: 0, gstCents: 0, amountCents: 0 });
// Ex-GST invoices (6 historical; not used for new job cards)
eq([2, 45.5, false, false], { subtotalCents: 9100, gstCents: 910, amountCents: 10010 });

// Every line: subtotal + GST = amount (the database refuses to finalise otherwise)
for (let q = 0.25; q <= 4; q += 0.25)
  for (let p = 0; p <= 300; p += 0.37) {
    const m = lineMoney(q, p, true, false);
    assert.equal(m.subtotalCents + m.gstCents, m.amountCents);
    assert.ok(Number.isInteger(m.gstCents) && Math.abs(m.gstCents - m.amountCents / 11) <= 0.5);
  }

console.log("gst ok");
