"use client";

import { useOptimistic, useState, useTransition } from "react";
import { money } from "@/lib/format";
import { SearchPicker } from "../../search/search-picker";
import { searchProducts } from "../../search/actions";
import { LINE_TYPES } from "../statuses";

export type Line = {
  id: string;
  item_code: string | null;
  line_type: string | null;
  description: string | null;
  quantity: number;
  unit_price: number;
  line_amount: number;
  line_subtotal: number | null;
  line_gst: number | null;
  pending?: boolean;
};
type Change = { type: "add"; line: Line } | { type: "remove"; id: string };

const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";
const cents = (n: number | null) => Math.round(Number(n ?? 0) * 100);

/**
 * Lines table + add form. Adds and removes show instantly (useOptimistic) and save in the
 * background; the server's figures replace the placeholder row when the save lands.
 */
export function JobLines({
  lines, locked, inc, stored, addAction, removeAction,
}: {
  lines: Line[];
  locked: boolean;
  inc: string; // "inc GST" | "ex GST"
  stored: { subtotal: number; gst: number; total: number } | null; // finalised: stored totals
  addAction: (formData: FormData) => Promise<{ error?: string }>;
  removeAction: (lineId: string) => Promise<void>;
}) {
  const [shown, apply] = useOptimistic(lines, (cur: Line[], c: Change) =>
    c.type === "add" ? [...cur, c.line] : cur.filter((l) => l.id !== c.id));
  const [error, setError] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [, startTransition] = useTransition();

  // Estimate from saved lines only (pending rows have no server figures yet). B4b owns the real maths.
  const saved = shown.filter((l) => !l.pending);
  const totals = stored ?? {
    subtotal: saved.reduce((s, l) => s + cents(l.line_subtotal ?? l.line_amount), 0) / 100,
    gst: saved.reduce((s, l) => s + cents(l.line_gst), 0) / 100,
    total: saved.reduce((s, l) => s + cents(l.line_amount), 0) / 100,
  };

  async function add(formData: FormData) {
    setError("");
    const label = String(formData.get("product_id_label") ?? "");
    apply({
      type: "add",
      line: {
        id: `pending-${Date.now()}`,
        item_code: label.split(" — ")[0] || null,
        line_type: formData.get("product_id") ? null : String(formData.get("line_type")),
        description: String(formData.get("description") || label.split(" — ")[1]?.replace(/ \(\$.*\)$/, "") || "…"),
        quantity: Number(formData.get("quantity")) || 0,
        unit_price: Number(formData.get("unit_price")) || 0,
        line_amount: 0, line_subtotal: null, line_gst: null, pending: true,
      },
    });
    const result = await addAction(formData);
    if (result?.error) setError(result.error);
    else setFormKey((k) => k + 1); // fresh form for the next line
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Description</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Unit ({inc})</th>
              <th className="px-3 py-2 text-right">Amount</th>
              {!locked && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-3 text-muted">No lines yet.</td></tr>
            )}
            {shown.map((l) => (
              <tr key={l.id} className={`border-b border-line ${l.pending ? "text-muted" : ""}`}>
                <td className="px-3 py-2">
                  {l.item_code ?? "—"}
                  {l.line_type && <span className="ml-1 whitespace-nowrap text-xs capitalize text-muted">{l.line_type}</span>}
                </td>
                <td className="px-3 py-2">{l.description}</td>
                <td className="px-3 py-2 text-right">{Number(l.quantity)}</td>
                <td className="px-3 py-2 text-right">{l.pending && !l.unit_price ? "…" : money(l.unit_price)}</td>
                <td className="px-3 py-2 text-right">{l.pending ? "saving…" : money(l.line_amount)}</td>
                {!locked && (
                  <td className="px-3 py-2 text-right">
                    {!l.pending && (
                      <button
                        type="button"
                        onClick={() => startTransition(async () => { apply({ type: "remove", id: l.id }); await removeAction(l.id); })}
                        className="text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot className="text-right">
            <tr><td colSpan={4} className="px-3 pt-2 text-muted">Subtotal</td><td className="px-3 pt-2">{money(totals.subtotal)}</td></tr>
            <tr><td colSpan={4} className="px-3 text-muted">GST</td><td className="px-3">{money(totals.gst)}</td></tr>
            <tr className="font-bold"><td colSpan={4} className="px-3 pb-2">Total{!locked && " (estimate)"}</td><td className="px-3 pb-2">{money(totals.total)}</td></tr>
          </tfoot>
        </table>
      </div>
      {!locked && (
        <form key={formKey} action={add} className="grid grid-cols-2 items-end gap-2 border-t border-line bg-canvas p-3 lg:grid-cols-[minmax(0,1.6fr)_7rem_minmax(0,1.4fr)_5rem_7rem_auto]">
          {error && <p role="alert" className="col-span-2 rounded border border-red-300 bg-red-50 p-2 text-sm lg:col-span-6">{error}</p>}
          <div className="col-span-2 flex min-w-0 flex-col gap-1 text-sm lg:col-span-1">
            Product
            <SearchPicker name="product_id" search={searchProducts} placeholder="Type an item code or name…" emptyLabel="Or leave blank for a custom line" />
          </div>
          <label className="flex flex-col gap-1 text-sm">
            Type
            <select name="line_type" defaultValue="labour" className={field} title="Used for custom lines; products keep their own type">
              {LINE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Description
            <input name="description" placeholder="Uses the product's if blank" className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Qty
            <input name="quantity" required defaultValue="1" inputMode="decimal" className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Unit {inc}
            <input name="unit_price" inputMode="decimal" placeholder="Product price" className={field} />
          </label>
          <button className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Add</button>
        </form>
      )}
    </>
  );
}
