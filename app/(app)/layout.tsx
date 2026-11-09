import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { logout } from "../login/actions";
import { SubmitButton } from "../submit-button";
import { xeroConfigured } from "@/lib/xero";
import { devModeUntil } from "@/lib/dev-mode";
import { myBranches } from "@/lib/branch";
import { BranchSwitcher } from "./branch-switcher";
import { NavLink } from "./nav-link";
import { PageSkeleton } from "./page-skeleton";
import { QuickAddMenu } from "./quick-add-menu";

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0 opacity-85" aria-hidden="true">
    <path d={d} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// The sidebar and top bar are static, so they're part of the instant shell Next prefetches;
// only the per-user bits (name, admin link, the staff check) wait for the session. Pages
// stream into a loading outline instead of blocking the click (see app/(app)/loading.tsx).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-panel px-4 py-1.5">
        <Link href="/dashboard" className="flex items-center gap-2 font-bold text-ink md:w-48">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-accent text-xs font-bold text-white">M</span>
          <span>Mel Auto Care</span>
        </Link>
        <Form action="/search" role="search" className="order-last w-full sm:order-none sm:max-w-md sm:flex-1">
          <input
            name="q"
            type="search"
            placeholder="Search rego, customer, phone, VIN, invoice…"
            aria-label="Search"
            className="w-full rounded border border-line bg-canvas px-3 py-1 text-sm focus:border-accent focus:bg-panel focus:outline-none"
          />
        </Form>
        <QuickAddMenu />
        <div className="ml-auto flex items-center gap-3 text-sm text-muted">
          <Suspense fallback={<span className="inline-block h-4 w-28 animate-pulse rounded bg-canvas" />}>
            <WhoAmI />
          </Suspense>
          <form action={logout}>
            <SubmitButton pendingText="Signing out…" className="rounded border border-line bg-btn px-2.5 py-1 text-xs text-ink hover:bg-btn-active">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="shrink-0 bg-sidebar text-sidebar-text md:w-52">
          <nav aria-label="Main navigation" className="flex flex-wrap px-2 py-1 md:flex-col md:px-0 md:py-2">
            <div className="hidden px-3 py-1.5 text-[11px] font-bold tracking-wider text-sidebar-text/60 uppercase md:block">
              Workshop
            </div>
            <NavLink href="/dashboard">
              <Icon d="M3 3h6v6H3V3zm8 0h6v4h-6V3zM3 11h6v6H3v-6zm8-2h6v8h-6V9z" />
              <span>Dashboard</span>
            </NavLink>
            <NavLink href="/diary">
              <Icon d="M4 5h12v12H4V5zm3-2v4m6-4v4M4 9h12" />
              <span>Booking Diary</span>
            </NavLink>
            <NavLink href="/jobs">
              <Icon d="M4 4h12v12H4V4zm3 4h6M7 12h4" />
              <span>Transaction Centre</span>
            </NavLink>
            <div className="hidden px-3 pt-4 pb-1.5 text-[11px] font-bold tracking-wider text-sidebar-text/60 uppercase md:block">
              Records
            </div>
            <NavLink href="/customers">
              <Icon d="M10 10a3 3 0 100-6 3 3 0 000 6zm-6 7a6 6 0 0112 0" />
              <span>Customers</span>
            </NavLink>
            <NavLink href="/vehicles">
              <Icon d="M3 12l2-5h10l2 5v4h-2v-1H5v1H3v-4zm2.5 0h.01M14.5 12h.01" />
              <span>Vehicles</span>
            </NavLink>
            <NavLink href="/vehicles?due=1">
              <Icon d="M10 4v6l4 2m4-2a8 8 0 11-16 0 8 8 0 0116 0z" />
              <span>Service due</span>
            </NavLink>
            <NavLink href="/products">
              <Icon d="M4 6l6-3 6 3v8l-6 3-6-3V6zm0 0l6 3 6-3m-6 3v8" />
              <span>Products</span>
            </NavLink>
            <Suspense>
              <AdminLink />
            </Suspense>
          </nav>
        </aside>
        <main className="min-w-0 flex-1 p-4">
          <Suspense fallback={<PageSkeleton />}>
            <StaffGate>{children}</StaffGate>
          </Suspense>
        </main>
      </div>
    </div>
  );
}

async function AdminLink() {
  const { staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") return null;
  return (
    <>
      <NavLink href="/reports">
        <Icon d="M4 16V9m4 7V5m4 11v-5m4 5V7" />
        <span>Reports</span>
      </NavLink>
      <div className="hidden px-3 pt-4 pb-1.5 text-[11px] font-bold tracking-wider text-sidebar-text/60 uppercase md:block">
        Admin
      </div>
      {xeroConfigured() && (
        <NavLink href="/xero">
          <Icon d="M4 10h12M10 4l6 6-6 6" />
          <span>Xero</span>
        </NavLink>
      )}
      {staff.role === "admin" && (
        <NavLink href="/staff">
          <Icon d="M7 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zm6 0a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2.5 16a4.5 4.5 0 019 0m1-4a4.5 4.5 0 015 4" />
          <span>Staff &amp; Logins</span>
        </NavLink>
      )}
    </>
  );
}

async function WhoAmI() {
  const { staff } = await requireStaff();
  if (!staff) return null;
  const dev = staff.role === "admin" && (await devModeUntil()) !== null;
  const { branches, current } = await myBranches();
  return (
    <>
      {current && (branches.length > 1
        ? <BranchSwitcher branches={branches.map((b) => ({ id: b.id, name: b.name }))} current={current.id} />
        : <span className="rounded bg-canvas px-2 py-0.5 text-xs font-bold">{current.name}</span>)}
      {dev && <Link href="/account" className="rounded bg-red-700 px-2 py-0.5 text-xs font-bold text-white">Developer mode</Link>}
      <Link href="/account" className="hover:text-ink hover:underline" title="My account">
        {staff.full_name} <span className="capitalize">({staff.role})</span>
      </Link>
    </>
  );
}

async function StaffGate({ children }: { children: React.ReactNode }) {
  const { staff } = await requireStaff();
  if (staff && (await myBranches()).current) return children;
  if (staff) {
    return (
      <p className="rounded border border-line bg-panel p-6">
        Your login isn&apos;t linked to a branch yet. Ask the developers to give you access.
      </p>
    );
  }
  return (
    <p className="rounded border border-line bg-panel p-6">
      This account isn&apos;t set up as staff yet. Ask an admin to add you.
    </p>
  );
}
