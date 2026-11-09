"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * "+ New ▾" drop-down: booking, job card or quote, prefilled with the vehicle (its owner
 * comes with it) or the customer. A customer's menu offers a booking per vehicle (bookings
 * need one), or adding a vehicle first. Closes on a click outside or Escape.
 */
export function NewMenu({ vehicleId, customerId, vehicles, small }: {
  vehicleId?: string;
  customerId?: string;
  vehicles?: { id: string; rego: string | null }[]; // customer menu: their vehicles
  small?: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (d?.open && (e.type === "keydown" ? (e as KeyboardEvent).key === "Escape" : !d.contains(e.target as Node))) d.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, []);

  const q = vehicleId ? `vehicle=${vehicleId}` : `customer=${customerId}`;
  const bookings: [string, string][] = vehicleId
    ? [["Booking", `/bookings/new?vehicle=${vehicleId}`]]
    : vehicles?.length
      ? vehicles.map((v) => [vehicles.length > 1 ? `Booking · ${v.rego ?? "no rego"}` : "Booking", `/bookings/new?vehicle=${v.id}`])
      : [["Booking (add vehicle first)", `/vehicles/new?customer=${customerId}&return_to=${encodeURIComponent("/bookings/new")}`]];
  const items = [...bookings, ["Job card", `/jobs/new?${q}`], ["Quote", `/jobs/new?type=quote&${q}`]];

  return (
    <details ref={ref} className="relative">
      <summary className={`cursor-pointer list-none whitespace-nowrap rounded font-normal [&::-webkit-details-marker]:hidden ${small ? "text-accent hover:underline" : "bg-accent px-3 py-1 text-sm text-white hover:bg-accent-dark"}`}>
        + New ▾
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-52 overflow-hidden rounded border border-line bg-panel py-1 text-sm font-normal shadow-lg">
        {items.map(([label, href]) => (
          <Link key={label} href={href} onClick={() => { if (ref.current) ref.current.open = false; }} className="block px-3 py-2 text-ink hover:bg-canvas">{label}</Link>
        ))}
      </div>
    </details>
  );
}
