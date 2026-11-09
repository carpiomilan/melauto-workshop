import { requireStaff } from "@/lib/staff";
import { devModeUntil, DEV_MINUTES } from "@/lib/dev-mode";
import { formatTime } from "@/lib/time";
import { ChangePasswordForm } from "../staff/forms";
import { changeOwnPassword } from "../staff/actions";
import { turnOffDevMode, turnOnDevMode } from "./actions";
import { DevModeForm } from "./dev-mode-form";

const panel = "max-w-xl overflow-hidden rounded border border-line bg-panel";

export default async function AccountPage() {
  const { supabase, staff } = await requireStaff();
  // Developer mode: admins, before go-live only.
  const cutover = staff?.role === "admin"
    ? (await supabase.from("xero_settings").select("value").eq("key", "cutover_date").maybeSingle()).data
    : { value: "" };
  const devUntil = cutover ? null : await devModeUntil();

  return (
    <div className="grid gap-4">
      <section className={panel}>
        <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">My account</h1>
        <p className="px-4 pt-3 text-sm">
          {staff?.full_name} <span className="capitalize text-muted">({staff?.role})</span>
        </p>
        <ChangePasswordForm action={changeOwnPassword} />
      </section>
      {!cutover && (
        <section className={panel}>
          <h2 className="border-t-2 border-t-red-700 bg-panel-head px-4 py-2 font-bold">Developer mode</h2>
          <div className="grid gap-3 p-4 text-sm">
            <p className="text-muted">
              For testing before go-live. While it&apos;s on, job cards, quotes and invoices made in this app show
              <strong> Delete (test data)</strong>, which removes them for good and frees their numbers. It&apos;s on this
              device only, for {DEV_MINUTES} minutes or until you sign out, and it disappears once the cutover date is set.
            </p>
            {devUntil ? (
              <form action={turnOffDevMode} className="flex flex-wrap items-center gap-3">
                <span className="rounded bg-red-700 px-2 py-0.5 font-bold text-white">On until {formatTime(new Date(devUntil).toISOString())}</span>
                <button className="rounded border border-line bg-white px-3 py-1.5 hover:bg-panel-head">Turn off</button>
              </form>
            ) : (
              <DevModeForm action={turnOnDevMode} />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
