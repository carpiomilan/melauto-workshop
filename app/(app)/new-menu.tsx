import Link from "next/link";

/**
 * "+ New ▾" drop-down (native <details>, no JS): booking, job card or quote, prefilled with
 * the vehicle (owner comes with it) or, with no vehicle, the customer.
 */
export function NewMenu({ vehicleId, customerId, small }: { vehicleId?: string; customerId?: string; small?: boolean }) {
  const q = vehicleId ? `vehicle=${vehicleId}` : `customer=${customerId}`;
  const items = [
    ...(vehicleId ? [["Booking", `/bookings/new?vehicle=${vehicleId}`]] : []),
    ["Job card", `/jobs/new?${q}`],
    ["Quote", `/jobs/new?type=quote&${q}`],
  ];
  return (
    <details className="relative">
      <summary className={`cursor-pointer list-none whitespace-nowrap rounded font-normal [&::-webkit-details-marker]:hidden ${small ? "text-accent hover:underline" : "bg-accent px-3 py-1 text-sm text-white hover:bg-accent-dark"}`}>
        + New ▾
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-36 overflow-hidden rounded border border-line bg-panel py-1 text-sm font-normal shadow-lg">
        {items.map(([label, href]) => (
          <Link key={label} href={href} className="block px-3 py-2 text-ink hover:bg-canvas">{label}</Link>
        ))}
      </div>
    </details>
  );
}
