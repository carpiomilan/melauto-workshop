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

/** "HH:MM" for a minutes-of-day value, for <input type="time">. */
export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
