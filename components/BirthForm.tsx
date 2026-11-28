"use client";
import { useEffect, useRef, useState } from "react";
import WhoIsThis from "./WhoIsThis";

type Place = { label: string; latitude: number; longitude: number; timezone: string };

export default function BirthForm({ endpoint, submitLabel, withRelationship = false, askWho = false, theirs = false, noTimeHint, onCollect, initial, onDone, onResult, extra, nameLabel, defaultRelationship = "partner" }: {
  endpoint: string; submitLabel: string; withRelationship?: boolean; extra?: Record<string, string>;
  /** Synastry: after the details, ask "Who is this to you?" (Friend · Partner · Family) before anything is written */
  askWho?: boolean; onResult?: (j: any) => void;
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
  const [name, setName] = useState(initial?.name ?? "");
  const [relationship, setRelationship] = useState(initial?.relationship ?? defaultRelationship);
  const [date, setDate] = useState(initial?.birth_date ?? "");
  const [time, setTime] = useState(initial?.birth_time ?? "");
  const [noTime, setNoTime] = useState(initial ? !initial.birth_time : false);
  const [q, setQ] = useState(initial?.birth_place ?? "");
  const [place, setPlace] = useState<Place | null>(initial?.latitude != null ? { label: initial.birth_place ?? "", latitude: initial.latitude!, longitude: initial.longitude!, timezone: initial.timezone! } : null);
  const [options, setOptions] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [stage, setStage] = useState<"details" | "who">("details");
  const [who, setWho] = useState<string | null>(null);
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
    if (askWho && stage === "details") { setStage("who"); return; }
    if (askWho && !who) { setErr("Choose who this is to you."); return; }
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

  const busyLabel = endpoint === "/api/buy" ? (submitLabel.endsWith("Free") ? "Starting your reading…" : "Opening secure checkout…")
    : endpoint.startsWith("/api/free") ? "Comparing your charts…" : "Saving…";
  if (askWho && stage === "who") return (
    <form onSubmit={submit}>
      <p className="who-summary">{name || "Born"} · {date}{noTime ? " · time unknown" : time ? ` · ${time}` : ""} · {place?.label.split(",")[0]} <button type="button" className="linklike" onClick={() => { setStage("details"); setErr(""); }}>Edit</button></p>
      <WhoIsThis value={who} onChange={v => { setWho(v); setErr(""); }} disabled={busy} />
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? busyLabel : submitLabel}</button>
    </form>
  );
  return (
    <form onSubmit={submit}>
      <div className="field"><label htmlFor="bf-name">{nameLabel ?? (withRelationship ? "Their name" : "Your first name")}</label>
        <input id="bf-name" required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></div>
      {withRelationship && (
        <div className="field"><label htmlFor="bf-rel">Who are they to you?</label>
          <select id="bf-rel" value={relationship} onChange={e => setRelationship(e.target.value)}>
            {["partner", "crush", "ex", "friend", "family", "business partner", "coworker"].map(r => <option key={r}>{r}</option>)}
          </select></div>
      )}
      <div className="row">
        <div className="field"><label htmlFor="bf-date">Birth date</label>
          <input id="bf-date" type="date" required min="1900-01-01" value={date} onChange={e => setDate(e.target.value)} /></div>
        <div className="field"><label htmlFor="bf-time">Birth time</label>
          <input id="bf-time" type="time" disabled={noTime} required={!noTime} value={time ?? ""} onChange={e => setTime(e.target.value)} /></div>
      </div>
      <div className="field"><label className="check"><input type="checkbox" checked={noTime} onChange={e => setNoTime(e.target.checked)} /> {withRelationship || theirs ? "I don't know their birth time" : "I don't know my birth time"}</label>
        {noTime && <p className="hint">{noTimeHint ? noTimeHint : withRelationship || theirs
          ? "That's fine: we'll compare what can be known from their birth date and place, and leave out their Rising sign, houses and anything that changes during the day."
          : "Without a time we skip houses, the Ascendant and the chart ruler, and the Moon may be a few degrees off."}</p>}</div>
      <div className="field suggest"><label htmlFor="bf-place">Birthplace</label>
        <input id="bf-place" required autoComplete="off" placeholder="Start typing a city" value={q}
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
      <button className="btn" disabled={busy}>{busy ? busyLabel : askWho ? "Continue" : submitLabel}</button>
    </form>
  );
}
