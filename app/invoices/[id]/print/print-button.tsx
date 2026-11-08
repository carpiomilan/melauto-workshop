"use client";

/** `title` becomes the suggested PDF file name in the print dialog. */
export function PrintButton({ title }: { title: string }) {
  return (
    <button type="button" onClick={() => { document.title = title; window.print(); }} className="rounded bg-accent px-4 py-1.5 font-bold text-white hover:bg-accent-dark">
      Print / Save as PDF
    </button>
  );
}
