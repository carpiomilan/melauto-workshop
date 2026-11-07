"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Pill-style top navigation; the active section is filled teal.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const active = usePathname().startsWith(href);
  return (
    <Link
      href={href}
      className={`rounded-full px-4 py-1.5 ${active ? "bg-accent text-white" : "text-ink hover:bg-canvas"}`}
    >
      {children}
    </Link>
  );
}
