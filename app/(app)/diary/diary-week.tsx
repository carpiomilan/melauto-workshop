import Link from "next/link";
import { addDays, formatShortDay, slotLabel } from "@/lib/time";
import type { DiaryBooking } from "./diary-board";

export function DiaryWeek({
  weekStart,
  today,
  bookings,
  showMechanic,
}: {
  weekStart: string;
  today: string;
  bookings: DiaryBooking[];
  showMechanic: boolean;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div className="overflow-x-auto border-t border-line">
      <div className="grid min-w-[48rem] grid-cols-7">
        {days.map((day) => {
          const isToday = day === today;
          const dayBookings = bookings.filter((b) => b.date === day);
          const dayLabel = formatShortDay(day);
          return (
            <div
              key={day}
              className={`flex min-h-96 flex-col border-r border-line last:border-r-0 ${isToday ? "bg-teal-50/30" : ""}`}
            >
              <div className="flex h-9 items-center justify-between border-b border-line px-2 text-sm">
                <Link
                  href={`/diary?date=${day}`}
                  className={`font-bold hover:text-accent hover:underline ${isToday ? "text-accent" : ""}`}
                >
                  {dayLabel}
                </Link>
                <Link
                  href={`/bookings/new?date=${day}`}
                  className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-btn-active hover:text-ink"
                  title={`Add booking on ${dayLabel}`}
                  aria-label={`Add booking on ${dayLabel}`}
                >
                  +
                </Link>
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-1.5">
                {dayBookings.map((b) => (
                  <Link
                    key={b.id}
                    href={`/bookings/${b.id}`}
                    className="rounded border-l-4 border-accent bg-teal-50 px-2 py-1 text-xs shadow-sm hover:bg-teal-100"
                  >
                    <span className="whitespace-nowrap font-bold">
                      {slotLabel(b.startMin)}–{slotLabel(b.endMin)}
                    </span>{" "}
                    {b.rego && <span className="font-bold">{b.rego}</span>}
                    {b.hasJobCard && <span className="ml-1 whitespace-nowrap rounded bg-accent px-1 text-white">JC</span>}
                    {b.title && <div className="truncate">{b.title}</div>}
                    {b.customer && <div className="truncate text-muted">{b.customer}</div>}
                    {showMechanic && (
                      <div className="truncate text-muted">{b.staffName || "Unassigned"}</div>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
