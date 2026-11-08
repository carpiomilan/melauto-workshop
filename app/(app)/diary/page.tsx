import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, DATE } from "@/lib/format";
import { addDays, dateOf, formatDay, formatWeekRange, minutesOfDay, startOfWeek, todayISO, zoned } from "@/lib/time";
import { DiaryBoard, type DiaryBooking } from "./diary-board";
import { DiaryWeek } from "./diary-week";


export default async function DiaryPage({ searchParams }: PageProps<"/diary">) {
  const { supabase } = await requireStaff(); // first: marks the render as per-request before reading the clock
  const { date: raw, view: rawView } = await searchParams;
  const today = todayISO();
  const date = typeof raw === "string" && DATE.test(raw) ? raw : today;
  const isWeek = rawView === "week";
  const weekStart = isWeek ? startOfWeek(date) : date;
  const rangeStart = isWeek ? weekStart : date;
  const rangeEnd = addDays(rangeStart, isWeek ? 7 : 1);

  const [mechanics, bookings] = await Promise.all([
    supabase.from("staff").select("id, full_name").eq("role", "mechanic").eq("active", true).order("full_name"),
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at, staff_id, title, invoice_id, customers(first_name, last_name, company_name), vehicles(rego)")
      .is("cancelled_at", null)
      .gte("starts_at", zoned(rangeStart, 0))
      .lt("starts_at", zoned(rangeEnd, 0))
      .order("starts_at"),
  ]);
  if (mechanics.error) throw mechanics.error;
  if (bookings.error) throw bookings.error;

  const staffById = new Map(mechanics.data.map((m) => [m.id, m.full_name]));
  const columns = [
    ...mechanics.data.map((m) => ({ id: m.id as string | null, name: m.full_name })),
    { id: null, name: "Unassigned" },
  ];
  const items: DiaryBooking[] = bookings.data.map((b) => ({
    id: b.id,
    date: dateOf(b.starts_at),
    startMin: minutesOfDay(b.starts_at),
    endMin: minutesOfDay(b.ends_at),
    staffId: b.staff_id,
    staffName: b.staff_id ? (staffById.get(b.staff_id) ?? "") : "",
    title: b.title ?? "",
    rego: b.vehicles?.rego ?? "",
    customer: customerName(b.customers),
    hasJobCard: b.invoice_id !== null,
  }));

  const btn = "border border-line bg-btn px-3 py-1 hover:bg-btn-active";
  const prevHref = isWeek ? `/diary?view=week&date=${addDays(weekStart, -7)}` : `/diary?date=${addDays(date, -1)}`;
  const todayHref = isWeek ? "/diary?view=week" : "/diary";
  const nextHref = isWeek ? `/diary?view=week&date=${addDays(weekStart, 7)}` : `/diary?date=${addDays(date, 1)}`;

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <div className="flex items-center gap-3 border-t-2 border-t-accent bg-panel-head px-4 py-2">
        <h1 className="text-lg font-bold">Booking Diary</h1>
        <Link href={`/bookings/new?date=${date}`} className="ml-auto rounded bg-accent px-3 py-1 text-white hover:bg-accent-dark">
          + New booking
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <h2 className="font-bold">{isWeek ? formatWeekRange(weekStart) : formatDay(date)}</h2>
        <div className="ml-auto flex" role="group" aria-label="Diary view">
          <Link
            href={`/diary?date=${date}`}
            aria-current={isWeek ? undefined : "page"}
            className={`rounded-l border border-line px-3 py-1 ${isWeek ? "bg-btn hover:bg-btn-active" : "bg-btn-active font-bold"}`}
          >
            Day
          </Link>
          <Link
            href={`/diary?view=week&date=${date}`}
            aria-current={isWeek ? "page" : undefined}
            className={`rounded-r border border-l-0 border-line px-3 py-1 ${isWeek ? "bg-btn-active font-bold" : "bg-btn hover:bg-btn-active"}`}
          >
            Week
          </Link>
        </div>
        <div className="flex">
          <Link href={prevHref} className={`${btn} rounded-l`} aria-label={isWeek ? "Previous week" : "Previous day"}>‹</Link>
          <Link href={todayHref} className={`${btn} border-l-0`}>Today</Link>
          <Link href={nextHref} className={`${btn} rounded-r border-l-0`} aria-label={isWeek ? "Next week" : "Next day"}>›</Link>
        </div>
        <form className="flex gap-1">
          {isWeek && <input type="hidden" name="view" value="week" />}
          <input type="date" name="date" defaultValue={date} className="rounded border border-line px-2 py-1" aria-label="Go to date" />
          <button className={`${btn} rounded`}>Go</button>
        </form>
      </div>
      {isWeek ? (
        <DiaryWeek weekStart={weekStart} today={today} bookings={items} showMechanic={mechanics.data.length > 0} />
      ) : (
        <DiaryBoard key={date} date={date} columns={columns} bookings={items} />
      )}
    </section>
  );
}
