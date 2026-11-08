import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { logout } from "../login/actions";
import { SubmitButton } from "../submit-button";
import { NavLink } from "./nav-link";
import { PageSkeleton } from "./page-skeleton";

// The header is static, so it's part of the instant shell Next prefetches; only the
// per-user bits (name, admin link, the staff check) wait for the session. Pages stream
// into a loading outline instead of blocking the click (see app/(app)/loading.tsx).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-4 border-b border-line bg-panel px-4 py-2">
        <Link href="/diary" className="mr-2 font-bold text-accent">
          Mel Auto Care
        </Link>
        <nav className="flex gap-1">
          <NavLink href="/diary">Booking Diary</NavLink>
          <NavLink href="/jobs">Jobs</NavLink>
          <NavLink href="/vehicles?due=1">Service due</NavLink>
          <Suspense>
            <AdminLink />
          </Suspense>
        </nav>
        <Form action="/search" role="search" className="ml-4 max-w-md flex-1">
          <input
            name="q"
            type="search"
            placeholder="Search rego, name, phone, VIN, invoice…"
            aria-label="Search"
            className="w-full rounded-full border border-line bg-canvas px-4 py-1.5 text-sm"
          />
        </Form>
        <div className="ml-auto flex items-center gap-3 text-sm text-muted">
          <Suspense fallback={<span className="inline-block h-4 w-32 animate-pulse rounded bg-canvas" />}>
            <WhoAmI />
          </Suspense>
          <form action={logout}>
            <SubmitButton pendingText="Signing out…" className="rounded border border-line bg-btn px-3 py-1 text-ink">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </header>
      <main className="flex-1 p-4">
        <Suspense fallback={<PageSkeleton />}>
          <StaffGate>{children}</StaffGate>
        </Suspense>
      </main>
    </div>
  );
}

async function AdminLink() {
  const { staff } = await requireStaff();
  return staff?.role === "admin" ? <NavLink href="/staff">Staff</NavLink> : null;
}

async function WhoAmI() {
  const { staff } = await requireStaff();
  if (!staff) return null;
  return (
    <Link href="/account" className="hover:underline" title="My account">
      {staff.full_name} <span className="capitalize">({staff.role})</span>
    </Link>
  );
}

async function StaffGate({ children }: { children: React.ReactNode }) {
  const { staff } = await requireStaff();
  if (staff) return children;
  return (
    <p className="rounded border border-line bg-panel p-6">
      This account isn&apos;t set up as staff yet. Ask an admin to add you.
    </p>
  );
}
