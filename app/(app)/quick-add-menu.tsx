"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function QuickAddMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1 rounded bg-accent px-3 py-1 text-sm font-bold text-white hover:bg-accent-dark"
      >
        <span>+ Quick Add</span>
        <span aria-hidden="true" className="text-xs opacity-80">▾</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded border border-line bg-panel py-1 text-sm shadow-lg"
        >
          <Link
            href="/bookings/new"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-3 py-2 text-ink hover:bg-canvas"
          >
            + Booking
          </Link>
          <Link
            href="/jobs/new"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-3 py-2 text-ink hover:bg-canvas"
          >
            + Job card
          </Link>
          <Link
            href="/jobs/new?type=quote"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-3 py-2 text-ink hover:bg-canvas"
          >
            + Quote
          </Link>
          <Link
            href="/customers/new"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-3 py-2 text-ink hover:bg-canvas"
          >
            + Customer
          </Link>
          <Link
            href="/vehicles/new"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-3 py-2 text-ink hover:bg-canvas"
          >
            + Vehicle
          </Link>
        </div>
      )}
    </div>
  );
}
