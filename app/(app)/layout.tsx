import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { logout } from "../login/actions";
import { SubmitButton } from "../submit-button";
import { NavLink } from "./nav-link";

// Staff-only app: every page is per-user and must not be cached, so render on the
// server per request instead of a prerendered shell (Next's documented opt-out).
export const instant = false;

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { staff } = await requireStaff();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-4 border-b border-line bg-panel px-4 py-2">
        <Link href="/diary" className="mr-2 font-bold text-accent">
          Mel Auto Care
        </Link>
        {staff && (
          <nav className="flex gap-1">
            <NavLink href="/diary">Booking Diary</NavLink>
            <NavLink href="/jobs">Jobs</NavLink>
            {staff.role === "admin" && <NavLink href="/staff">Staff</NavLink>}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3 text-sm text-muted">
          {staff && (
            <Link href="/account" className="hover:underline" title="My account">
              {staff.full_name} <span className="capitalize">({staff.role})</span>
            </Link>
          )}
          <form action={logout}>
            <SubmitButton pendingText="Signing out…" className="rounded border border-line bg-btn px-3 py-1 text-ink">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </header>
      <main className="flex-1 p-4">
        {staff ? (
          children
        ) : (
          <p className="rounded border border-line bg-panel p-6">
            This account isn&apos;t set up as staff yet. Ask an admin to add you.
          </p>
        )}
      </main>
    </div>
  );
}
