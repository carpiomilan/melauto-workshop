import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, DATE } from "@/lib/format";
import { addDays, formatDay, minutesOfDay, todayISO, zoned } from "@/lib/time";
import { DiaryBoard, type DiaryBooking } from "./diary-board";

// Per-user, uncached page: render per request (the layout's opt-out doesn't carry down).
export const instant = false;

export default async function DiaryPage({ searchParams }: PageProps<"/diary">) {
  const { supabase } = await requireStaff(); // first: marks the render as per-request before reading the clock
  const { date: raw } = await searchParams;
  const date = typeof raw === "string" && DATE.test(raw) ? raw : todayISO();

  const [mechanics, bookings] = await Promise.all([
    supabase.from("staff").select("id, full_name").eq("role", "mechanic").eq("active", true).order("full_name"),
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at, staff_id, title, invoice_id, customers(first_name, last_name, company_name), vehicles(rego)")
      .is("cancelled_at", null)
      .gte("starts_at", zoned(date, 0))
      .lt("starts_at", zoned(addDays(date, 1), 0))
      .order("starts_at"),
  ]);
  if (mechanics.error) throw mechanics.error;
  if (bookings.error) throw bookings.error;

  const columns = [
    ...mechanics.data.map((m) => ({ id: m.id as string | null, name: m.full_name })),
    { id: null, name: "Unassigned" },
  ];
  const items: DiaryBooking[] = bookings.data.map((b) => ({
    id: b.id,
    startMin: minutesOfDay(b.starts_at),
    endMin: minutesOfDay(b.ends_at),
    staffId: b.staff_id,
    title: b.title ?? "",
    rego: b.vehicles?.rego ?? "",
    customer: customerName(b.customers),
    hasJobCard: b.invoice_id !== null,
  }));

  const btn = "border border-line bg-btn px-3 py-1 hover:bg-btn-active";
  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <div className="flex items-center gap-3 border-t-2 border-t-accent bg-panel-head px-4 py-2">
        <h1 className="text-lg font-bold">Booking Diary</h1>
        <Link href={`/bookings/new?date=${date}`} className="ml-auto rounded bg-accent px-3 py-1 text-white hover:bg-accent-dark">
          + New booking
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <h2 className="font-bold">{formatDay(date)}</h2>
        <div className="ml-auto flex">
          <Link href={`/diary?date=${addDays(date, -1)}`} className={`${btn} rounded-l`} aria-label="Previous day">‹</Link>
          <Link href="/diary" className={`${btn} border-l-0`}>Today</Link>
          <Link href={`/diary?date=${addDays(date, 1)}`} className={`${btn} rounded-r border-l-0`} aria-label="Next day">›</Link>
        </div>
        <form className="flex gap-1">
          <input type="date" name="date" defaultValue={date} className="rounded border border-line px-2 py-1" aria-label="Go to date" />
          <button className={`${btn} rounded`}>Go</button>
        </form>
      </div>
      <DiaryBoard key={date} date={date} columns={columns} bookings={items} />
    </section>
  );
}
