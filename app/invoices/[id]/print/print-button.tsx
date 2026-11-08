"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded bg-accent px-4 py-1.5 font-bold text-white hover:bg-accent-dark">
      Print / Save as PDF
    </button>
  );
}
