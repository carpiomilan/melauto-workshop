"use client";

import { useOptimistic, useState, useTransition } from "react";
import { money } from "@/lib/format";
import { SearchPicker } from "../../search/search-picker";
import { searchProducts, type Option } from "../../search/actions";
import { groupLines, LINE_TYPES } from "../statuses";

export type Line = {
  id: string;
  item_code: string | null;
  line_type: string | null;
  description: string | null;
  comment?: string | null; // prints under the line
  job_card_comment?: string | null; // for the mechanic
  quantity: number;
  unit_price: number;
  line_amount: number;
  line_subtotal: number | null;
  line_gst: number | null;
  updated_at?: string;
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
  lines, locked, inc, stored, addAction, removeAction, updateAction,
}: {
  lines: Line[];
  locked: boolean;
  inc: string; // "inc GST" | "ex GST"
  stored: { subtotal: number; gst: number; total: number } | null; // finalised: stored totals
  addAction: (formData: FormData) => Promise<{ error?: string }>;
  removeAction: (lineId: string) => Promise<void>;
  updateAction: (lineId: string, formData: FormData) => Promise<{ error?: string }>;
}) {
  const [shown, apply] = useOptimistic(lines, (cur: Line[], c: Change) =>
    c.type === "add" ? [...cur, c.line] : cur.filter((l) => l.id !== c.id));
  const [error, setError] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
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
        line_type: String(formData.get("line_type")),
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
            {groupLines(shown).map((g) => [
              <tr key={`${g.type}-h`} className="bg-canvas"><td colSpan={6} className="px-3 py-1 text-xs font-bold uppercase text-muted">{g.label}</td></tr>,
              ...g.lines.map((l) => editing === l.id ? (
              <EditRow key={l.id} line={l} action={updateAction.bind(null, l.id)} done={() => setEditing(null)} />
            ) : (
              <tr key={l.id} className={`border-b border-line ${l.pending ? "text-muted" : ""}`}>
                <td className="code px-3 py-2">
                  <div className="code-wrap">
                    {l.item_code ?? "—"}
                    {l.line_type && <span className="ml-1 whitespace-nowrap text-xs capitalize text-muted">{l.line_type}</span>}
                  </div>
                </td>
                <td className="px-3 py-2">
                  {l.description}
                  {l.comment && <div className="mt-0.5 whitespace-pre-wrap text-xs italic text-muted">{l.comment}</div>}
                  {l.job_card_comment && (
                    <div className="mt-0.5 whitespace-pre-wrap text-xs text-amber-800"><span className="font-bold">Mechanic: </span>{l.job_card_comment}</div>
                  )}
                </td>
                <td className="px-3 py-2 text-right">{Number(l.quantity)}</td>
                <td className="px-3 py-2 text-right">{l.pending && !l.unit_price ? "…" : money(l.unit_price)}</td>
                <td className="px-3 py-2 text-right">{l.pending ? "saving…" : money(l.line_amount)}</td>
                {!locked && (
                  <td className="px-3 py-2 text-right">
                    {!l.pending && (
                      <span className="flex justify-end gap-3 whitespace-nowrap">
                        <button type="button" onClick={() => setEditing(l.id)} className="text-accent hover:underline">Edit</button>
                        <button
                          type="button"
                          onClick={() => startTransition(async () => { apply({ type: "remove", id: l.id }); await removeAction(l.id); })}
                          className="text-red-700 hover:underline"
                        >
                          Remove
                        </button>
                      </span>
                    )}
                  </td>
                )}
              </tr>
            )),
              <tr key={`${g.type}-t`} className="border-b border-line text-right"><td colSpan={4} className="px-3 py-1 text-xs text-muted">{g.label} total</td><td className="whitespace-nowrap px-3 py-1 text-xs font-bold">{money(g.lines.filter((l) => !l.pending).reduce((t, l) => t + cents(l.line_amount), 0) / 100)}</td>{!locked && <td />}</tr>,
            ])}
          </tbody>
          <tfoot className="text-right">
            <tr><td colSpan={4} className="px-3 pt-2 text-muted">Subtotal</td><td className="px-3 pt-2">{money(totals.subtotal)}</td></tr>
            <tr><td colSpan={4} className="px-3 text-muted">GST</td><td className="px-3">{money(totals.gst)}</td></tr>
            <tr className="font-bold"><td colSpan={4} className="px-3 pb-2">Total{!locked && " (estimate)"}</td><td className="px-3 pb-2">{money(totals.total)}</td></tr>
          </tfoot>
        </table>
      </div>
      {!locked && <AddLineForm key={formKey} add={add} error={error} inc={inc} />}
    </>
  );
}

/** Picking a product fills in its description and price; both can be changed for this line only. */
function AddLineForm({ add, error, inc }: { add: (fd: FormData) => Promise<void>; error: string; inc: string }) {
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [type, setType] = useState("labour");
  const [comment, setComment] = useState("");
  const [jcComment, setJcComment] = useState("");
  function onPick(o: Option | null) {
    if (o?.type) setType(o.type);
    setComment(o?.comment ?? "");
    setJcComment(o?.jobCardComment ?? "");
    setDescription(o?.description ?? "");
    setPrice(o?.price === null || o?.price === undefined ? "" : o.price.toFixed(2));
  }
  return (
    <form action={add} className="grid grid-cols-2 items-start gap-2 border-t border-line bg-canvas p-3 lg:grid-cols-[minmax(0,1.6fr)_7rem_minmax(0,1.4fr)_5rem_7rem_auto]">
          {error && <p role="alert" className="col-span-2 rounded border border-red-300 bg-red-50 p-2 text-sm lg:col-span-6">{error}</p>}
          <div className="col-span-2 flex min-w-0 flex-col gap-1 text-sm lg:col-span-1">
            Product
            <SearchPicker name="product_id" search={searchProducts} onPick={onPick} placeholder="Type an item code or name…" emptyLabel="Or leave blank for a custom line" />
          </div>
          <label className="flex flex-col gap-1 text-sm">
            Type
            <select name="line_type" value={type} onChange={(e) => setType(e.target.value)} className={field}>
              {LINE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Description
            <input name="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was done or supplied" className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Qty
            <input name="quantity" required defaultValue="1" inputMode="decimal" className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Unit {inc}
            <input name="unit_price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0.00" className={field} />
          </label>
          <button className="mt-6 rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Add</button>
          <label className="col-span-2 flex flex-col gap-1 text-sm lg:col-span-3">
            Comment <span className="text-xs text-muted">(prints under the line, e.g. what the service covers)</span>
            <textarea name="comment" rows={comment.split("\n").length > 2 ? 4 : 2} value={comment} onChange={(e) => setComment(e.target.value)} className={field} />
          </label>
          <label className="col-span-2 flex flex-col gap-1 text-sm lg:col-span-3">
            Mechanic note <span className="text-xs text-muted">(job card only, not printed)</span>
            <textarea name="job_card_comment" rows={2} value={jcComment} onChange={(e) => setJcComment(e.target.value)} className={field} />
          </label>
    </form>
  );
}

/** Changes one line's description, quantity or price on this job card only (the product keeps its defaults). */
function EditRow({ line, action, done }: { line: Line; action: (fd: FormData) => Promise<{ error?: string }>; done: () => void }) {
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const formId = `edit-${line.id}`;
  return (
    <tr className="border-b border-line bg-canvas align-top">
      <td className="px-3 py-2">
        {line.item_code ?? "—"}
        <form
          id={formId}
          action={(fd) => startSaving(async () => {
            const r = await action(fd);
            if (r?.error) setError(r.error); else done();
          })}
        >
          <input type="hidden" name="updated_at" value={line.updated_at ?? ""} />
        </form>
      </td>
      <td className="px-3 py-2">
        <input form={formId} name="description" required defaultValue={line.description ?? ""} aria-label="Description" className={field} />
        <textarea form={formId} name="comment" rows={3} defaultValue={line.comment ?? ""} placeholder="Comment (prints under the line)" aria-label="Comment" className={`${field} mt-1 text-xs`} />
        <textarea form={formId} name="job_card_comment" rows={2} defaultValue={line.job_card_comment ?? ""} placeholder="Mechanic note (not printed)" aria-label="Mechanic note" className={`${field} mt-1 text-xs`} />
        {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      </td>
      <td className="px-3 py-2"><input form={formId} name="quantity" required defaultValue={Number(line.quantity)} inputMode="decimal" aria-label="Quantity" className={`${field} w-16 text-right`} /></td>
      <td className="px-3 py-2"><input form={formId} name="unit_price" required defaultValue={Number(line.unit_price).toFixed(2)} inputMode="decimal" aria-label="Unit price" className={`${field} w-24 text-right`} /></td>
      <td className="px-3 py-2 text-right text-muted">{money(line.line_amount)}</td>
      <td className="px-3 py-2 text-right">
        <span className="flex justify-end gap-3 whitespace-nowrap">
          <button form={formId} disabled={saving} className="text-accent hover:underline disabled:opacity-60">{saving ? "Saving…" : "Save"}</button>
          <button type="button" onClick={done} className="text-muted hover:underline">Cancel</button>
        </span>
      </td>
    </tr>
  );
}
