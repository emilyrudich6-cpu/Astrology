"use client";
// The full chart comparison as shown on /synastry: both wheels, the placements side by side, the closest connections,
// and the written preview. Used by the free comparison and by the Emily example.
import type { ReactNode } from "react";
import ChartWheel from "./ChartWheel";

export type Profile = { name: string; born: string; sun: string; moon: string; rising: string; venus: string; mars: string };
export type Wheel = { planets: { name: string; lon: number; retrograde: boolean }[]; cusps: number[] | null; asc: number | null };
export type Preview = { relationship: string; you: Profile; founder: Profile; note: string[]; wheels: Wheel[]; aspects: { id: string; aspect: string; orb: string }[]; text: string };

const ROWS: [string, keyof Profile][] = [["Sun", "sun"], ["Moon", "moon"], ["Rising", "rising"], ["Venus", "venus"], ["Mars", "mars"]];

export default function ComparisonView({ res, heading, children }: { res: Preview; heading: string; children?: ReactNode }) {
  const theirName = res.founder.name || "Them";
  return (
    <div className="founder-result" aria-live="polite">
      <p className="type-label">{heading}</p>
      <div className="duo-wheels" aria-hidden="true">
        <div className="w1"><ChartWheel label="Your chart" planets={res.wheels[0].planets} cusps={res.wheels[0].cusps} asc={res.wheels[0].asc} /></div>
        <div className="w2"><ChartWheel label={`${theirName}'s chart`} planets={res.wheels[1].planets} cusps={res.wheels[1].cusps} asc={res.wheels[1].asc} /></div>
      </div>
      <table className="data">
        <thead><tr><th></th><th>You</th><th>{theirName}</th></tr></thead>
        <tbody>{ROWS.map(([label, k]) => <tr key={k}><th scope="row">{label}</th><td>{res.you[k]}</td><td>{res.founder[k]}</td></tr>)}</tbody>
      </table>
      {res.text && res.text.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}
      {res.aspects.length > 0 && (
        <>
          <h4>Your closest connections</h4>
          <ul className="founder-aspects">{res.aspects.map(x => <li key={x.id}>{x.aspect.replace(`${res.you.name}'s`, "Your")} <span className="hint">orb {x.orb}</span></li>)}</ul>
        </>
      )}
      {res.note.map((n, i) => <p key={i} className="hint">{n}</p>)}
      <p className="hint">For entertainment and self-reflection.</p>
      {children}
    </div>
  );
}
