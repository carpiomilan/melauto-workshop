import Link from "next/link";
import { addDays, slotLabel } from "@/lib/time";
import type { DiaryBooking } from "./diary-board";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHOWN = 3; // bookings listed per day before "+N more"

/** Mon–Sun weeks covering the month. Each day lists its first bookings; the date opens the day view. */
export function DiaryMonth({ gridStart, weeks, month, today, bookings }: {
  gridStart: string; weeks: number; month: string; today: string; bookings: DiaryBooking[];
}) {
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));
  return (
    <div className="overflow-x-auto border-t border-line">
      <div className="grid min-w-[48rem] grid-cols-7">
        {DOW.map((d) => <div key={d} className="border-b border-line px-2 py-1 text-xs font-bold text-muted">{d}</div>)}
        {days.map((day) => {
          const list = bookings.filter((b) => b.date === day);
          const inMonth = day.startsWith(month);
          return (
            <div key={day} className={`min-h-28 min-w-0 border-r border-b border-line p-1 text-xs [&:nth-child(7n)]:border-r-0 ${inMonth ? "" : "bg-canvas text-muted"} ${day === today ? "bg-teal-50/50" : ""}`}>
              <div className="flex items-center justify-between">
                <Link href={`/diary?date=${day}`} className={`rounded px-1 font-bold hover:underline ${day === today ? "bg-accent text-white" : ""}`}>
                  {Number(day.slice(8))}
                </Link>
                <Link href={`/bookings/new?date=${day}`} className="rounded px-1 text-muted hover:bg-btn-active hover:text-ink" title="Add booking">+</Link>
              </div>
              <ul className="mt-1 grid gap-0.5">
                {list.slice(0, SHOWN).map((b) => (
                  <li key={b.id} className="min-w-0">
                    <Link href={`/bookings/${b.id}`} className="block truncate rounded bg-teal-50 px-1 hover:bg-teal-100" title={[b.rego, b.customer, b.title].filter(Boolean).join(" · ")}>
                      <span className="font-bold">{slotLabel(b.startMin)}</span> {b.rego || b.customer || b.title}
                    </Link>
                  </li>
                ))}
                {list.length > SHOWN && (
                  <li><Link href={`/diary?date=${day}`} className="px-1 text-accent hover:underline">+{list.length - SHOWN} more</Link></li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
