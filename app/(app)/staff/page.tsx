import { requireStaff } from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { AddStaffForm, StaffRowForm } from "./forms";
import { createStaff, resetPassword, updateStaff } from "./actions";

// Per-user, uncached page: render per request (the layout's opt-out doesn't carry down).
export const instant = false;

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";

export default async function StaffPage() {
  const { supabase, staff: me } = await requireStaff();
  if (me?.role !== "admin") {
    return <p className="rounded border border-line bg-panel p-6">Only admins can manage staff.</p>;
  }

  const { data: staff, error } = await supabase
    .from("staff")
    .select("id, full_name, role, active")
    .order("active", { ascending: false })
    .order("full_name");
  if (error) throw error;

  // Login emails live in Supabase Auth, not in our tables: admin-only lookup.
  const { data: users } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  const emailById = new Map((users?.users ?? []).map((u) => [u.id, u.email ?? ""]));

  return (
    <div className="grid gap-4">
      <section className={panel}>
        <h1 className={`${head} text-lg`}>Add a staff member</h1>
        <p className="px-4 pt-3 text-sm text-muted">
          Everyone gets their own login. Mechanics appear as a column in the diary. Give the person their email and the
          temporary password; they can change it under <strong>My account</strong>.
        </p>
        <AddStaffForm action={createStaff} />
      </section>
      <section className={panel}>
        <h2 className={head}>Staff ({staff.filter((s) => s.active).length} active)</h2>
        {staff.map((s) => (
          <StaffRowForm
            key={`${s.id}:${s.full_name}:${s.role}:${s.active}`}
            action={updateStaff.bind(null, s.id)}
            resetAction={resetPassword.bind(null, s.id)}
            person={s}
            email={emailById.get(s.id) ?? ""}
            isMe={s.id === me.id}
          />
        ))}
      </section>
    </div>
  );
}
