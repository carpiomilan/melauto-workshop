// The workshop runs on Melbourne time, whatever timezone the server is in.
export const TZ = "Australia/Melbourne";

const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }); // en-CA gives YYYY-MM-DD

/** Today's date in Melbourne, as YYYY-MM-DD. */
export function todayISO(): string {
  return dateFmt.format(new Date());
}

/** Melbourne date (YYYY-MM-DD) of an instant. */
export function dateOf(iso: string): string {
  return dateFmt.format(new Date(iso));
}

/** UTC offset in Melbourne on a date, e.g. "+11:00". */
// ponytail: measured at noon, so times inside the 2–3am DST changeover are off by an
// hour. Irrelevant for workshop hours; use Temporal if that ever matters.
export function offsetOn(dateISO: string): string {
  const name = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, timeZoneName: "longOffset" })
    .formatToParts(new Date(`${dateISO}T12:00:00Z`))
    .find((p) => p.type === "timeZoneName")!.value; // "GMT+11:00"
  return name.replace("GMT", "") || "+00:00";
}

/** An ISO timestamp for a Melbourne wall-clock time, e.g. ("2026-11-09", 510) → 08:30 local. */
export function zoned(dateISO: string, minutesOfDay: number): string {
  const h = String(Math.floor(minutesOfDay / 60)).padStart(2, "0");
  const m = String(minutesOfDay % 60).padStart(2, "0");
  return `${dateISO}T${h}:${m}:00${offsetOn(dateISO)}`;
}

/** Minutes since local midnight in Melbourne. */
export function minutesOfDay(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: TZ, hour: "numeric", minute: "numeric", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return get("hour") * 60 + get("minute");
}

export function addDays(dateISO: string, days: number): string {
  const d = new Date(`${dateISO}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function formatDay(dateISO: string): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(`${dateISO}T12:00:00Z`));
}

export function formatShortDay(dateISO: string): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC", weekday: "short", day: "numeric", month: "short",
  }).format(new Date(`${dateISO}T12:00:00Z`));
}

/** Monday (YYYY-MM-DD) of the Mon–Sun week containing `dateISO`. */
export function startOfWeek(dateISO: string): string {
  const dow = new Date(`${dateISO}T12:00:00Z`).getUTCDay();
  return addDays(dateISO, dow === 0 ? -6 : 1 - dow);
}

export function formatWeekRange(mondayISO: string): string {
  const sundayISO = addDays(mondayISO, 6);
  const start = new Date(`${mondayISO}T12:00:00Z`);
  const end = new Date(`${sundayISO}T12:00:00Z`);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const endStr = new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  }).format(end);
  if (sameMonth && sameYear) return `${start.getUTCDate()}–${endStr}`;
  const startStr = new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }),
  }).format(start);
  return `${startStr} – ${endStr}`;
}

/** Compact 12-hour label for minutes since midnight, e.g. 510 → "8:30am". */
export function slotLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}${minutes % 60 ? `:${String(minutes % 60).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** "HH:MM" for a minutes-of-day value, for <input type="time">. */
export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
