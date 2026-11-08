"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

// Sidebar nav link with a teal indicator when active. Reads the URL, so it sits
// inside Suspense (see nav-link.tsx).
export function ActiveNavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [path, query] = href.split("?");

  let active = path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
  if (active && query) {
    const wanted = new URLSearchParams(query);
    for (const [k, v] of wanted.entries()) {
      if (searchParams.get(k) !== v) active = false;
    }
  } else if (active && path === "/vehicles" && searchParams.get("due") === "1") {
    // Keep "Vehicles" and "Service due" distinct when ?due=1 is open.
    active = false;
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2 border-b-2 px-3 py-2 text-sm md:gap-2.5 md:border-b-0 md:border-l-4 ${
        active
          ? "border-b-accent bg-sidebar-hover font-bold text-white md:border-l-accent"
          : "border-b-transparent text-sidebar-text hover:bg-sidebar-hover hover:text-white md:border-l-transparent"
      }`}
    >
      {children}
    </Link>
  );
}
