"use client";
// "What's the connection?": the one relationship question for a new synastry run, asked after the birth details.
// Five full-width choices in a fixed order. Nothing is selected by default and one tap starts the run.
// Closing it returns to the screen underneath with the details still filled in. Opening or closing never spends anything.
import { useEffect, useId, useRef } from "react";
import { CONNECTIONS, type Connection } from "@/lib/relationship";

export default function RelationshipSheet({ open, onPick, onClose }: { open: boolean; onPick: (value: Connection) => void; onClose: () => void }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const returnTo = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      // Keep Tab inside the sheet while it is open
      const items = Array.from(panel.current.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
      if (!items.length) return;
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); returnTo?.focus?.(); };
  }, [open]);

  if (!open) return null;
  return (
    <div className="rel-sheet-layer">
      <div className="rel-sheet-backdrop" onClick={() => onClose()} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} className="rel-sheet">
        <div className="rel-sheet-head">
          <h2 id={titleId} className="rel-sheet-title">What’s the connection?</h2>
          <button type="button" className="rel-sheet-close" onClick={() => onClose()}>Close</button>
        </div>
        <p className="rel-sheet-note">Pick one and the chart comparison starts. Closing this keeps your details.</p>
        <div className="rel-options" role="group" aria-label="Kind of connection">
          {CONNECTIONS.map(c => (
            <button key={c.value} type="button" className="rel-option" data-connection={c.value} onClick={() => onPick(c.value)}>
              <span className="rel-option-label">{c.label}</span>
              <span className="rel-option-hint">{c.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
