"use client";
// "Compare with mine" on /synastry: no account needed. The visitor enters only their own birth details, answers
// "Who is this to you?", and sees a short preview. The founder's chart comes from the server and stays private.
import { useEffect, useState } from "react";
import Link from "next/link";
import BirthForm from "./BirthForm";
import ChartWheel from "./ChartWheel";

type Profile = { name: string; born: string; sun: string; moon: string; rising: string; venus: string; mars: string };
type Wheel = { planets: { name: string; lon: number; retrograde: boolean }[]; cusps: number[] | null; asc: number | null };
type Preview = { relationship: string; you: Profile; founder: Profile; note: string[]; wheels: Wheel[]; aspects: { id: string; aspect: string; orb: string }[]; text: string };

const ROWS: [string, keyof Profile][] = [["Sun", "sun"], ["Moon", "moon"], ["Rising", "rising"], ["Venus", "venus"], ["Mars", "mars"]];

export default function FounderCompare({ fullCta }: { fullCta: string }) {
  const [open, setOpenState] = useState(false);
  const [res, setRes] = useState<Preview | null>(null);
  // Opening Emily's example makes the page's synastry type Platonic, even if Romantic was picked above
  const setOpen = (v: boolean) => { setOpenState(v); if (v) window.dispatchEvent(new CustomEvent("vp:synastry-type", { detail: "platonic" })); };
  // Opened from a link (e.g. the homepage): /synastry?emily=1#founder
  useEffect(() => {
    if (new URLSearchParams(location.search).get("emily") === "1" || location.hash === "#founder") {
      setOpen(true);
      setTimeout(() => document.getElementById("founder")?.scrollIntoView({ block: "start" }), 50);
    }
  }, []);
  // "Don't know anyone?" → a separate, always-platonic flow with Emily's chart already in (no type picker)
  if (!open) return (
    <div className="founder-teaser">
      <p className="founder-q">Don&apos;t know anyone?</p>
      <button type="button" className="linklike founder-link" onClick={() => setOpen(true)}>See an example</button>
    </div>
  );
  if (!res) return (
    <div className="founder-form bubble">
      <h2>Compare your chart with Emily · Platonic example</h2>
      <p className="support">My chart&apos;s already here. Add yours to see how we&apos;d get along as friends.</p>
      <p className="founder-free">Free, no account needed</p>
      <h3>Your birth details</h3>
      <BirthForm endpoint="/api/free/founder" extra={{ relationship: "platonic" }} submitLabel="Compare with Emily" noTimeHint="You can still compare. Your chart will have a little less detail." onResult={j => setRes(j as Preview)} />
    </div>
  );
  return (
    <div className="founder-result" aria-live="polite">
      <p className="type-label">Platonic Synastry · You + Emily</p>
      <div className="duo-wheels" aria-hidden="true">
        <div className="w1"><ChartWheel label="Your chart" planets={res.wheels[0].planets} cusps={res.wheels[0].cusps} asc={res.wheels[0].asc} /></div>
        <div className="w2"><ChartWheel label="Emily's chart" planets={res.wheels[1].planets} cusps={res.wheels[1].cusps} asc={res.wheels[1].asc} /></div>
      </div>
      <table className="data">
        <thead><tr><th></th><th>You</th><th>Emily</th></tr></thead>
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
      <p className="hint">A preview, for entertainment and self-reflection.</p>
      <div className="duo-cta">
        <Link className="btn primary hot-pink" href={`/login?next=${encodeURIComponent("/buy/synastry")}`}>{fullCta}</Link>
        <p className="hint"><button type="button" className="linklike" onClick={() => setRes(null)}>Change my answer</button></p>
      </div>
    </div>
  );
}
