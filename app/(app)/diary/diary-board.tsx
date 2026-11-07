"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { moveBooking } from "./actions";

export type DiaryBooking = {
  id: string;
  startMin: number; // minutes since local midnight
  endMin: number;
  staffId: string | null;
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

const label = (m: number) => {
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

// ponytail: native HTML drag and drop, so dragging works with a mouse but not on
// touch screens. Add pointer-event dragging if staff use the diary on tablets.
export function DiaryBoard({ date, columns, bookings }: { date: string; columns: Column[]; bookings: DiaryBooking[] }) {
  const router = useRouter();
  // Shows a drag straight away, then follows the server's data once the save finishes
  // (or snaps back by itself if it fails).
  const [items, setOptimistic] = useOptimistic(bookings);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const grab = useRef(0); // where on the block the drag started, in px

  const rows = [];
  for (let m = DAY_START; m < DAY_END; m += 30) rows.push(m);

  function minutesAt(col: HTMLElement, clientY: number, step: number) {
    const y = clientY - col.getBoundingClientRect().top;
    return DAY_START + Math.round(y / PX / step) * step;
  }

  function drop(e: React.DragEvent<HTMLDivElement>, staffId: string | null) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    const b = items.find((x) => x.id === id);
    if (!b) return;
    const length = b.endMin - b.startMin;
    const start = Math.min(Math.max(minutesAt(e.currentTarget, e.clientY - grab.current, SNAP), DAY_START), DAY_END - length);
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

  function newBookingAt(e: React.MouseEvent<HTMLDivElement>, staffId: string | null) {
    if (e.target !== e.currentTarget) return; // clicked a booking, not the empty slot
    const start = Math.min(minutesAt(e.currentTarget, e.clientY - 18, 30), DAY_END - 30);
    router.push(`/bookings/new?date=${date}&time=${start}${staffId ? `&staff=${staffId}` : ""}`);
  }

  return (
    <div className={`border-t border-line ${pending ? "opacity-80" : ""}`}>
      {error && <p role="alert" className="bg-red-50 px-4 py-2 text-red-700">{error}</p>}
      <div className="flex overflow-x-auto">
        {/* time labels */}
        <div className="w-16 shrink-0 border-r border-line">
          <div className="h-9 border-b border-line" />
          {rows.map((m) => (
            <div key={m} style={{ height: 30 * PX }} className="border-b border-line pr-2 text-right text-xs text-muted">
              {label(m)}
            </div>
          ))}
        </div>
        {columns.map((col) => (
          <div key={col.id ?? "unassigned"} className="min-w-44 flex-1 border-r border-line last:border-r-0">
            <div className={`flex h-9 items-center justify-center border-b border-line text-sm font-bold ${col.id ? "" : "text-muted"}`}>
              {col.name}
            </div>
            <div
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
                    className="absolute inset-x-1 cursor-grab overflow-hidden rounded border-l-4 border-accent bg-teal-50 px-2 py-1 text-xs shadow-sm hover:bg-teal-100"
                    style={{ top: (b.startMin - DAY_START) * PX, height: Math.max((b.endMin - b.startMin) * PX - 2, 20) }}
                  >
                    <span className="font-bold">{label(b.startMin)}–{label(b.endMin)}</span>{" "}
                    {b.rego && <span className="font-bold">{b.rego}</span>}
                    {b.hasJobCard && <span className="ml-1 rounded bg-accent px-1 text-white">JC</span>}
                    <div className="truncate">{b.title}</div>
                    <div className="truncate text-muted">{b.customer}</div>
                  </Link>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
