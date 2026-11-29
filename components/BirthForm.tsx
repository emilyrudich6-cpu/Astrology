"use client";
import { useEffect, useId, useRef, useState } from "react";
import WhoIsThis from "./WhoIsThis";
import { WHO, normalizeWho } from "@/lib/relationship";

type Place = { label: string; latitude: number; longitude: number; timezone: string };

export default function BirthForm({ endpoint, submitLabel, withRelationship = false, askWho = false, whoHeading, initialWho, theirs = false, noTimeHint, onCollect, initial, onDone, onResult, extra, nameLabel, defaultRelationship = "partner" }: {
  endpoint: string; submitLabel: string; withRelationship?: boolean; extra?: Record<string, string>;
  /** Synastry: after the details, ask "Who is this to you?" (Friend · Partner · Family) before anything is written */
  askWho?: boolean; onResult?: (j: any) => void;
  /** The picker's heading (regular comparison: "What type of synastry?") and an already-chosen type */
  whoHeading?: string; initialWho?: string | null;
  /** The form is for someone else's details (changes "my birth time" to "their birth time") */
  theirs?: boolean;
  /** What to say when "I don't know my birth time" is ticked (defaults to the technical note) */
  noTimeHint?: string;
  /** Collect the details without sending them anywhere (the next step sends them) */
  onCollect?: (data: Record<string, unknown>) => void;
  nameLabel?: string; defaultRelationship?: string;
  initial?: Partial<{ name: string; relationship: string; birth_date: string; birth_time: string | null; birth_place: string; latitude: number; longitude: number; timezone: string }>;
  onDone?: () => void;
}) {
  const uid = useId().replace(/:/g, ""); // each form gets its own field ids, so labels never fill the other form
  const [name, setName] = useState(initial?.name ?? "");
  const [relationship, setRelationship] = useState<string>(normalizeWho(initial?.relationship ?? defaultRelationship) ?? "platonic");
  const [date, setDate] = useState(initial?.birth_date ?? "");
  const [time, setTime] = useState(initial?.birth_time ?? "");
  const [noTime, setNoTime] = useState(initial ? !initial.birth_time : false);
  const [q, setQ] = useState(initial?.birth_place ?? "");
  const [place, setPlace] = useState<Place | null>(initial?.latitude != null ? { label: initial.birth_place ?? "", latitude: initial.latitude!, longitude: initial.longitude!, timezone: initial.timezone! } : null);
  const [options, setOptions] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // The type is chosen first: no birth details show until Platonic or Romantic is picked
  const [who, setWho] = useState<string | null>(initialWho ?? null);
  const [stage, setStage] = useState<"details" | "who">(askWho && !initialWho ? "who" : "details");
  // If the page changes the type (e.g. Emily's example switches it to Platonic), the form follows
  useEffect(() => { if (initialWho) setWho(initialWho); }, [initialWho]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (place && q === place.label) { setOptions([]); return; }
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setOptions([]); return; }
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      setOptions(r.ok ? await r.json() : []);
    }, 200);
  }, [q, place]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!place) { setErr("Pick the birthplace from the list so we know its exact location."); return; }
    if (askWho && !who) { setStage("who"); setErr("Choose Platonic or Romantic first."); return; }
    const data = { name, relationship: askWho ? who : relationship, birth_date: date, birth_time: noTime ? null : time || null, birth_place: place.label, latitude: place.latitude, longitude: place.longitude, timezone: place.timezone };
    if (onCollect) { onCollect(data); return; }
    setBusy(true);
    const r = await fetch(endpoint, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...extra, name, relationship: askWho ? who : relationship, birth_date: date, birth_time: noTime ? null : time || null, birth_place: place.label, latitude: place.latitude, longitude: place.longitude, timezone: place.timezone }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); setErr(j.error ?? "Something went wrong. Try again."); return; }
    if (j.url) { location.href = j.url; return; } // stays "Opening secure checkout…" until Stripe's page loads
    setBusy(false);
    if (onResult) { onResult(j); return; }
    if (onDone) onDone(); else if (j.redirect) location.href = j.redirect;
  }

  const isCheckout = endpoint === "/api/buy";
  const busyLabel = isCheckout ? (submitLabel.endsWith("Free") ? "Starting your chart…" : "Opening secure checkout…")
    : endpoint.startsWith("/api/free") ? "Comparing your charts…" : "Saving…";
  if (askWho && stage === "who") return (
    <div className="who-first">
      <WhoIsThis value={who} heading={whoHeading} onChange={v => { setWho(v); setErr(""); }} />
      {err && <p className="error" role="alert">{err}</p>}
      <button type="button" className="btn" onClick={() => { if (who) { setStage("details"); setErr(""); } else setErr("Choose Platonic or Romantic first."); }}>Continue</button>
    </div>
  );
  return (
    <form onSubmit={submit}>
      <div className="field"><label htmlFor={`${uid}-name`}>{nameLabel ?? (withRelationship ? "Their name" : "Your first name")}</label>
        <input id={`${uid}-name`} required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></div>
      {withRelationship && (
        <div className="field"><label htmlFor={`${uid}-rel`}>What kind of connection is this?</label>
          <select id={`${uid}-rel`} value={relationship} onChange={e => setRelationship(e.target.value)}>
            {WHO.map(w => <option key={w.value} value={w.value}>{w.label}: {w.hint}</option>)}
          </select></div>
      )}
      <div className="row">
        <div className="field"><label htmlFor={`${uid}-date`}>Birth date</label>
          <input id={`${uid}-date`} type="date" required min="1900-01-01" value={date} onChange={e => setDate(e.target.value)} /></div>
        <div className="field"><label htmlFor={`${uid}-time`}>Birth time</label>
          <input id={`${uid}-time`} type="time" disabled={noTime} required={!noTime} value={time ?? ""} onChange={e => setTime(e.target.value)} /></div>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={noTime} onChange={e => setNoTime(e.target.checked)} /> {withRelationship || theirs ? "I don't know their birth time" : "I don't know my birth time"}</label>
        {noTime && <p className="hint">{noTimeHint ? noTimeHint : withRelationship || theirs
          ? "That's fine: we'll compare what can be known from their birth date and place, and leave out their Rising sign, houses and anything that changes during the day."
          : "Without a time we skip houses, the Ascendant and the chart ruler, and the Moon may be a few degrees off."}</p>}</div>
      <div className="field suggest"><label htmlFor={`${uid}-place`}>Birthplace</label>
        <input id={`${uid}-place`} required autoComplete="off" placeholder="Start typing a city" value={q}
          onChange={e => { setQ(e.target.value); setPlace(null); }} aria-autocomplete="list" />
        {options.length > 0 && (
          <ul role="listbox">
            {options.map(o => (
              <li key={`${o.label}${o.latitude}`}><button type="button" onClick={() => { setPlace(o); setQ(o.label); setOptions([]); }}>{o.label}</button></li>
            ))}
          </ul>
        )}
        {place && <p className="hint">Time zone: {place.timezone}. Daylight saving at the time of birth is handled automatically.</p>}
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      {askWho && who && <p className="who-summary">{who === "romantic" ? "Romantic" : "Platonic"} synastry <button type="button" className="linklike" onClick={() => setStage("who")}>Change</button></p>}
      <button className={isCheckout ? "btn hot-pink" : "btn"} disabled={busy}>{busy ? busyLabel : submitLabel}</button>
    </form>
  );
}
