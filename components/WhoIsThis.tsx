"use client";
// The same question and choices in every synastry flow: Friend · Partner · Family
import { WHO } from "@/lib/relationship";

export default function WhoIsThis({ value, onChange, disabled }: { value: string | null; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <fieldset className="who-step" disabled={disabled}>
      <legend>Who is this to you?</legend>
      <div className="who-choices" role="radiogroup" aria-label="Who is this to you?">
        {WHO.map(w => (
          <button key={w.value} type="button" role="radio" aria-checked={value === w.value}
            className={`who-choice${value === w.value ? " on" : ""}`} onClick={() => onChange(w.value)}>{w.label}</button>
        ))}
      </div>
    </fieldset>
  );
}
