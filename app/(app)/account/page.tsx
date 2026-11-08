import { requireStaff } from "@/lib/staff";
import { ChangePasswordForm } from "../staff/forms";
import { changeOwnPassword } from "../staff/actions";

// Per-user, uncached page: render per request (the layout's opt-out doesn't carry down).
export const instant = false;

export default async function AccountPage() {
  const { staff } = await requireStaff();
  return (
    <section className="max-w-xl overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">My account</h1>
      <p className="px-4 pt-3 text-sm">
        {staff?.full_name} <span className="capitalize text-muted">({staff?.role})</span>
      </p>
      <ChangePasswordForm action={changeOwnPassword} />
    </section>
  );
}
