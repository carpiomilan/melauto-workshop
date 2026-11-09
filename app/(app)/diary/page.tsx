import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, DATE } from "@/lib/format";
import { addDays, dateOf, formatDay, formatWeekRange, minutesOfDay, startOfWeek, todayISO, zoned } from "@/lib/time";
import { DiaryBoard, type DiaryBooking } from "./diary-board";
import { DiaryWeek } from "./diary-week";
import { DiaryMonth } from "./diary-month";

/** First of the month `n` months from the month of `dateISO`. */
const monthStart = (dateISO: string, n = 0) => {
  const d = new Date(`${dateISO.slice(0, 8)}01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};


export default async function DiaryPage({ searchParams }: PageProps<"/diary">) {
  const { supabase } = await requireStaff(); // first: marks the render as per-request before reading the clock
  const { date: raw, view: rawView } = await searchParams;
  const today = todayISO();
  const date = typeof raw === "string" && DATE.test(raw) ? raw : today;
  const view = rawView === "week" || rawView === "month" ? rawView : "day";
  const isWeek = view === "week";
  const weekStart = isWeek ? startOfWeek(date) : date;
  // Month: whole Mon–Sun weeks covering the month.
  const month = monthStart(date);
  const gridStart = startOfWeek(month);
  const weeks = Math.ceil((Date.parse(monthStart(date, 1)) - Date.parse(gridStart)) / (7 * 86_400_000));
  const rangeStart = view === "month" ? gridStart : weekStart;
  const rangeEnd = addDays(rangeStart, view === "month" ? weeks * 7 : isWeek ? 7 : 1);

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
  const step = { day: [addDays(date, -1), addDays(date, 1)], week: [addDays(weekStart, -7), addDays(weekStart, 7)], month: [monthStart(date, -1), monthStart(date, 1)] }[view];
  const viewQ = view === "day" ? "" : `view=${view}&`;
  const prevHref = `/diary?${viewQ}date=${step[0]}`;
  const todayHref = view === "day" ? "/diary" : `/diary?view=${view}`;
  const nextHref = `/diary?${viewQ}date=${step[1]}`;
  const title = view === "month"
    ? new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${month}T12:00:00Z`))
    : isWeek ? formatWeekRange(weekStart) : formatDay(date);

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <div className="flex items-center gap-3 border-t-2 border-t-accent bg-panel-head px-4 py-2">
        <h1 className="text-lg font-bold">Booking Diary</h1>
        <Link href={`/bookings/new?date=${date}`} className="ml-auto rounded bg-accent px-3 py-1 text-white hover:bg-accent-dark">
          + New booking
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <h2 className="font-bold">{title}</h2>
        <div className="ml-auto flex" role="group" aria-label="Diary view">
          {(["day", "week", "month"] as const).map((v, i) => (
            <Link
              key={v}
              href={v === "day" ? `/diary?date=${date}` : `/diary?view=${v}&date=${date}`}
              aria-current={view === v ? "page" : undefined}
              className={`border border-line px-3 py-1 capitalize ${i === 0 ? "rounded-l" : "border-l-0"} ${i === 2 ? "rounded-r" : ""} ${view === v ? "bg-btn-active font-bold" : "bg-btn hover:bg-btn-active"}`}
            >
              {v}
            </Link>
          ))}
        </div>
        <div className="flex">
          <Link href={prevHref} className={`${btn} rounded-l`} aria-label={`Previous ${view}`}>‹</Link>
          <Link href={todayHref} className={`${btn} border-l-0`}>Today</Link>
          <Link href={nextHref} className={`${btn} rounded-r border-l-0`} aria-label={`Next ${view}`}>›</Link>
        </div>
        <form className="flex gap-1">
          {view !== "day" && <input type="hidden" name="view" value={view} />}
          <input type="date" name="date" defaultValue={date} className="rounded border border-line px-2 py-1" aria-label="Go to date" />
          <button className={`${btn} rounded`}>Go</button>
        </form>
      </div>
      {view === "month" ? (
        <DiaryMonth gridStart={gridStart} weeks={weeks} month={month.slice(0, 7)} today={today} bookings={items} />
      ) : isWeek ? (
        <DiaryWeek weekStart={weekStart} today={today} bookings={items} showMechanic={mechanics.data.length > 0} />
      ) : (
        <DiaryBoard key={date} date={date} columns={columns} bookings={items} />
      )}
    </section>
  );
}
