"use client";
// The connection-type picker used in every synastry flow: Platonic or Romantic. Nothing is selected to start.
import { WHO } from "@/lib/relationship";

export default function WhoIsThis({ value, onChange, disabled, heading = "What kind of connection is this?" }: { value: string | null; onChange: (v: string) => void; disabled?: boolean; heading?: string }) {
  return (
    <fieldset className="who-step" disabled={disabled}>
      <legend>{heading}</legend>
      <div className="who-choices two" role="radiogroup" aria-label={heading}>
        {WHO.map(w => (
          <button key={w.value} type="button" role="radio" aria-checked={value === w.value}
            className={`who-choice${value === w.value ? " on" : ""}`} onClick={() => onChange(w.value)}>
            <span className="who-label">{w.label}</span>
            <span className="who-hint">{w.hint}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
