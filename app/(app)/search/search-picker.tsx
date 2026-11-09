"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import type { Option } from "./actions";

/**
 * Search-as-you-type picker for forms. Submits the chosen id as `name` (and its label as
 * `${name}_label`, so a failed save can restore it). Fetches only the top matches, so a
 * page never has to ship thousands of options.
 */
export function SearchPicker({
  name, search, initial, placeholder, emptyLabel, footer, onPick,
}: {
  name: string;
  search: (q: string) => Promise<Option[]>;
  initial?: Option | null;
  placeholder: string;
  emptyLabel: string; // what "nothing chosen" means, e.g. "(No vehicle yet)"
  footer?: React.ReactNode; // e.g. an "add new" link, shown under the results
  onPick?: (o: Option | null) => void;
}) {
  const [chosen, setChosen] = useState<Option | null>(initial ?? null);
  const [text, setText] = useState("");
  const [results, setResults] = useState<Option[]>([]);
  const [answeredFor, setAnsweredFor] = useState(""); // the text the current results belong to
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searching, startSearch] = useTransition();
  const listId = useId();
  const seq = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  // The list floats above everything (fixed), so a panel's overflow can't cut it off. It
  // opens below the box, or above it when there's more room there, and fits the screen.
  const [place, setPlace] = useState<React.CSSProperties>({});
  const showList = open && text.trim() !== "";
  useLayoutEffect(() => {  // before paint, so the list never flashes unplaced
    if (!showList) return;
    const update = () => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const below = innerHeight - r.bottom - 8, above = r.top - 8;
      const up = below < 200 && above > below;
      setPlace({
        position: "fixed", left: r.left, width: r.width, maxHeight: Math.min(288, up ? above : below),
        ...(up ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
      });
    };
    update();
    addEventListener("scroll", update, true);
    addEventListener("resize", update);
    return () => { removeEventListener("scroll", update, true); removeEventListener("resize", update); };
  }, [showList]);

  useEffect(() => {
    if (!open || !text.trim()) return;
    const mine = ++seq.current;
    const t = setTimeout(() => {
      startSearch(async () => {
        const r = await search(text);
        if (mine === seq.current) { setResults(r); setActive(0); setAnsweredFor(text); } // ignore stale replies
      });
    }, 180);
    return () => clearTimeout(t);
  }, [text, open, search]);

  function pick(o: Option | null) {
    setChosen(o);
    onPick?.(o);
    setText("");
    setResults([]);
    setOpen(false);
  }

  return (
    <div ref={box} className="relative min-w-0">
      <input type="hidden" name={name} value={chosen?.id ?? ""} />
      <input type="hidden" name={`${name}_label`} value={chosen?.label ?? ""} />
      {chosen && !open ? (
        <div className="flex items-center gap-2 rounded border border-line px-2 py-1.5">
          {/* w-0 + flex-1: the label fills the space but never sets the form's minimum width. */}
          <span className="w-0 min-w-0 flex-1 truncate" title={chosen.label}>{chosen.label}</span>
          <button type="button" onClick={() => { setOpen(true); }} className="text-sm text-accent hover:underline">Change</button>
          <button type="button" onClick={() => pick(null)} className="text-sm text-muted hover:underline" aria-label="Clear">✕</button>
        </div>
      ) : (
        <input
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          autoComplete="off"
          autoFocus={open && !!chosen}
          value={text}
          placeholder={chosen ? `Replacing: ${chosen.label}` : placeholder}
          onChange={(e) => { setText(e.target.value); setOpen(true); if (!e.target.value.trim()) setResults([]); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && results[active]) { e.preventDefault(); pick(results[active]); }
            if (e.key === "Escape") { setOpen(false); }
          }}
          className="w-full rounded border border-line px-2 py-1.5"
        />
      )}
      {showList && (
        <ul id={listId} role="listbox" style={place} className={`z-50 overflow-auto rounded border border-line bg-panel shadow-lg ${answeredFor !== text ? "opacity-60" : ""}`}>
          {(searching || answeredFor !== text) && results.length === 0 && <li className="px-2 py-1.5 text-sm text-muted">Searching…</li>}
          {!searching && answeredFor === text && results.length === 0 && <li className="px-2 py-1.5 text-sm text-muted">No matches</li>}
          {footer && <li className="border-b border-line px-2 py-1.5 text-sm" onMouseDown={(e) => e.preventDefault()}>{footer}</li>}
          {results.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}
              className={`cursor-pointer px-2 py-1.5 text-sm ${i === active ? "bg-teal-50" : ""}`}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
      {!chosen && !open && <p className="mt-1 text-xs text-muted">{emptyLabel}</p>}
    </div>
  );
}
