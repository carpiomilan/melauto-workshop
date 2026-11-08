"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { slotLabel } from "@/lib/time";
import { moveBooking } from "./actions";

export type DiaryBooking = {
  id: string;
  date: string; // YYYY-MM-DD in Melbourne
  startMin: number; // minutes since local midnight
  endMin: number;
  staffId: string | null;
  staffName: string;
  title: string;
  rego: string;
  customer: string;
  hasJobCard: boolean;
};
type Column = { id: string | null; name: string };

const DAY_START = 7 * 60; // 7:00am
const DAY_END = 18 * 60; // 6:00pm
const PX = 1.2; // pixels per minute (36px per half-hour row)
const SNAP = 15; // minutes

type TouchDrag = {
  pointerId: number;
  id: string;
  grabY: number;
  startX: number;
  startY: number;
  moved: boolean;
  length: number;
  staffId: string | null;
  startMin: number;
};

// Mouse uses native HTML drag and drop; touch/pen uses Pointer Events so staff can drag
// bookings on workshop tablets without pulling in a drag library.
export function DiaryBoard({ date, columns, bookings }: { date: string; columns: Column[]; bookings: DiaryBooking[] }) {
  const router = useRouter();
  // Shows a drag straight away, then follows the server's data once the save finishes
  // (or snaps back by itself if it fails).
  const [items, setOptimistic] = useOptimistic(bookings);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ id: string; staffId: string | null; startMin: number; endMin: number } | null>(null);
  const grab = useRef(0); // where on the block a mouse drag started, in px
  const touchDrag = useRef<TouchDrag | null>(null);
  const justDragged = useRef(false);

  const rows = [];
  for (let m = DAY_START; m < DAY_END; m += 30) rows.push(m);

  function minutesAt(col: HTMLElement, clientY: number, step: number) {
    const y = clientY - col.getBoundingClientRect().top;
    return DAY_START + Math.round(y / PX / step) * step;
  }

  function commitMove(id: string, staffId: string | null, rawStart: number) {
    const b = items.find((x) => x.id === id);
    if (!b) return;
    const length = b.endMin - b.startMin;
    const start = Math.min(Math.max(rawStart, DAY_START), DAY_END - length);
    if (start === b.startMin && staffId === b.staffId) return;
    setError("");
    startTransition(async () => {
      setOptimistic(items.map((x) => (x.id === id ? { ...x, staffId, startMin: start, endMin: start + length } : x)));
      try {
        await moveBooking(id, staffId, date, start);
      } catch {
        setError("Couldn't move that booking. It's been put back.");
      }
    });
  }

  function drop(e: React.DragEvent<HTMLDivElement>, staffId: string | null) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (!id) return;
    commitMove(id, staffId, minutesAt(e.currentTarget, e.clientY - grab.current, SNAP));
  }

  function pointerDown(e: React.PointerEvent<HTMLAnchorElement>, b: DiaryBooking) {
    if (e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touchDrag.current = {
      pointerId: e.pointerId,
      id: b.id,
      grabY: e.clientY - e.currentTarget.getBoundingClientRect().top,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      length: b.endMin - b.startMin,
      staffId: b.staffId,
      startMin: b.startMin,
    };
  }

  function pointerMove(e: React.PointerEvent<HTMLAnchorElement>) {
    const d = touchDrag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
      d.moved = true;
    }
    const colEl = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset.diaryCol !== undefined);
    if (!colEl) return;
    const staffId = colEl.dataset.diaryCol || null;
    const startMin = Math.min(Math.max(minutesAt(colEl, e.clientY - d.grabY, SNAP), DAY_START), DAY_END - d.length);
    d.staffId = staffId;
    d.startMin = startMin;
    setPreview((prev) =>
      prev && prev.id === d.id && prev.staffId === staffId && prev.startMin === startMin
        ? prev
        : { id: d.id, staffId, startMin, endMin: startMin + d.length },
    );
  }

  function pointerUp(e: React.PointerEvent<HTMLAnchorElement>) {
    const d = touchDrag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    touchDrag.current = null;
    setPreview(null);
    if (!d.moved) return;
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 350);
    commitMove(d.id, d.staffId, d.startMin);
  }

  function pointerCancel(e: React.PointerEvent<HTMLAnchorElement>) {
    if (touchDrag.current?.pointerId === e.pointerId) {
      touchDrag.current = null;
      setPreview(null);
    }
  }

  function newBookingAt(e: React.MouseEvent<HTMLDivElement>, staffId: string | null) {
    if (justDragged.current) return;
    if (e.target !== e.currentTarget) return; // clicked a booking, not the empty slot
    const start = Math.min(minutesAt(e.currentTarget, e.clientY - 18, 30), DAY_END - 30);
    router.push(`/bookings/new?date=${date}&time=${start}${staffId ? `&staff=${staffId}` : ""}`);
  }

  const previewBooking = preview ? items.find((x) => x.id === preview.id) : null;

  return (
    <div className={`border-t border-line ${pending ? "opacity-80" : ""}`}>
      {error && <p role="alert" className="bg-red-50 px-4 py-2 text-red-700">{error}</p>}
      <div className="flex overflow-x-auto">
        {/* time labels */}
        <div className="w-16 shrink-0 border-r border-line">
          <div className="h-9 border-b border-line" />
          {rows.map((m) => (
            <div key={m} style={{ height: 30 * PX }} className="border-b border-line pr-2 text-right text-xs text-muted">
              {slotLabel(m)}
            </div>
          ))}
        </div>
        {columns.map((col) => (
          <div key={col.id ?? "unassigned"} className="min-w-44 flex-1 border-r border-line last:border-r-0">
            <div className={`flex h-9 items-center justify-center border-b border-line text-sm font-bold ${col.id ? "" : "text-muted"}`}>
              {col.name}
            </div>
            <div
              data-diary-col={col.id ?? ""}
              className="relative cursor-copy"
              style={{
                height: (DAY_END - DAY_START) * PX,
                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${30 * PX - 1}px, var(--color-line) ${30 * PX - 1}px, var(--color-line) ${30 * PX}px)`,
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => drop(e, col.id)}
              onClick={(e) => newBookingAt(e, col.id)}
              title="Click an empty slot to add a booking"
            >
              {items
                .filter((b) => b.staffId === col.id)
                .map((b) => (
                  <Link
                    key={b.id}
                    href={`/bookings/${b.id}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", b.id);
                      grab.current = e.clientY - e.currentTarget.getBoundingClientRect().top;
                    }}
                    onPointerDown={(e) => pointerDown(e, b)}
                    onPointerMove={pointerMove}
                    onPointerUp={pointerUp}
                    onPointerCancel={pointerCancel}
                    onLostPointerCapture={pointerCancel}
                    onClick={(e) => {
                      if (justDragged.current) e.preventDefault();
                    }}
                    className={`absolute inset-x-1 cursor-grab touch-none select-none overflow-hidden rounded border-l-4 border-accent bg-teal-50 px-2 py-1 text-xs shadow-sm hover:bg-teal-100 ${preview?.id === b.id ? "opacity-40" : ""}`}
                    style={{ top: (b.startMin - DAY_START) * PX, height: Math.max((b.endMin - b.startMin) * PX - 2, 20) }}
                  >
                    <span className="font-bold">{slotLabel(b.startMin)}–{slotLabel(b.endMin)}</span>{" "}
                    {b.rego && <span className="font-bold">{b.rego}</span>}
                    {b.hasJobCard && <span className="ml-1 rounded bg-accent px-1 text-white">JC</span>}
                    <div className="truncate">{b.title}</div>
                    <div className="truncate text-muted">{b.customer}</div>
                  </Link>
                ))}
              {preview && previewBooking && preview.staffId === col.id && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1 z-10 overflow-hidden rounded border-l-4 border-accent bg-teal-100/90 px-2 py-1 text-xs shadow-md ring-1 ring-accent"
                  style={{ top: (preview.startMin - DAY_START) * PX, height: Math.max((preview.endMin - preview.startMin) * PX - 2, 20) }}
                >
                  <span className="font-bold">{slotLabel(preview.startMin)}–{slotLabel(preview.endMin)}</span>{" "}
                  {previewBooking.rego && <span className="font-bold">{previewBooking.rego}</span>}
                  {previewBooking.hasJobCard && <span className="ml-1 rounded bg-accent px-1 text-white">JC</span>}
                  <div className="truncate">{previewBooking.title}</div>
                  <div className="truncate text-muted">{previewBooking.customer}</div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
