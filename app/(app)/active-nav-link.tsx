"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Pill-style nav link, filled teal when its section is open. Reads the URL, so it sits
// inside Suspense (see nav-link.tsx).
export function ActiveNavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = href.split("?")[0];
  const active = usePathname().startsWith(path);
  return (
    <Link
      href={href}
      className={`rounded-full px-4 py-1.5 ${active ? "bg-accent text-white" : "text-ink hover:bg-canvas"}`}
    >
      {children}
    </Link>
  );
}
