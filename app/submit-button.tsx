"use client";

import { useFormStatus } from "react-dom";

// Disables itself while its form's Server Function runs, so a second click
// can't cancel the first (which looked like "nothing happens" on sign-in).
export function SubmitButton({
  children,
  pendingText,
  className,
}: {
  children: React.ReactNode;
  pendingText: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} aria-disabled={pending} className={`${className ?? ""} disabled:opacity-60`}>
      {pending ? pendingText : children}
    </button>
  );
}
