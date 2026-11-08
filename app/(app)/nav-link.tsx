import { Suspense } from "react";
import Link from "next/link";
import { ActiveNavLink } from "./active-nav-link";

// Plain link in the instant shell; the teal "you are here" highlight needs the URL, so it
// streams in a moment later. Same size either way, so nothing shifts.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <Link
          href={href}
          className="flex items-center gap-2 border-b-2 border-b-transparent px-3 py-2 text-sm text-sidebar-text hover:bg-sidebar-hover hover:text-white md:gap-2.5 md:border-b-0 md:border-l-4 md:border-l-transparent"
        >
          {children}
        </Link>
      }
    >
      <ActiveNavLink href={href}>{children}</ActiveNavLink>
    </Suspense>
  );
}
