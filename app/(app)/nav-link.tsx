import { Suspense } from "react";
import Link from "next/link";
import { ActiveNavLink } from "./active-nav-link";

// Plain link in the instant shell; the teal "you are here" highlight needs the URL, so it
// streams in a moment later. Same size either way, so nothing shifts.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Suspense fallback={<Link href={href} className="rounded-full px-4 py-1.5 text-ink hover:bg-canvas">{children}</Link>}>
      <ActiveNavLink href={href}>{children}</ActiveNavLink>
    </Suspense>
  );
}
