"use client";
// First Connection · Free: the synastry type first, then your details, their details, then one real connection.
// No account needed to see it; saving it asks for one and carries the result through signup.
import { useEffect, useState } from "react";
import BirthForm from "./BirthForm";
import WhoIsThis from "./WhoIsThis";
import { typeLabel } from "@/lib/relationship";
import { decodeBirth } from "@/lib/freechart";

/** Where the free chart hands its first person to this form: the browser tab only, never the URL */
export const CHART_HANDOFF_KEY = "vp_compare_me";

type Result = { relationship?: string; you: string; them: string; aspect: string; yourPoint: string; theirPoint: string; orbText: string; line: string; approximate: boolean };
const KEY = "vp_first_connection";

/** `fullCta`/`fullHref`/`offerNote`: the one upgrade button and its one-line offer, shown once below the form or result */
export default function FirstConnection({ signedIn, fullCta, fullHref, offerNote }: { signedIn: boolean; fullCta: string; fullHref: string; offerNote: string }) {
  // The type comes first; nothing is selected to start
  const [who, setWho] = useState<string | null>(null);
  const [typed, setTyped] = useState(false);
  // Emily's example is always Platonic: when it opens, this picker switches to Platonic too
  useEffect(() => {
    const on = (e: Event) => setWho((e as CustomEvent).detail === "romantic" ? "romantic" : "platonic");
    window.addEventListener("vp:synastry-type", on);
    return () => window.removeEventListener("vp:synastry-type", on);
  }, []);
  const [err, setErr] = useState("");
  const [fromChart, setFromChart] = useState(false);
  const [draft, setDraft] = useState<Record<string, any> | null>(null); // "Edit" reopens the form with these filled in
  const [me, setMe] = useState<Record<string, unknown> | null>(null);
  const [res, setRes] = useState<{ result?: Result; token?: string; used?: boolean; none?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  // From a finished free chart: that chart becomes "You" here (with an Edit link). It travels in this tab's storage as the
  // same encoded chart the result page already holds, so no birth details go into this page's address.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("from")) return;
    let token: string | null = null;
    try { token = sessionStorage.getItem(CHART_HANDOFF_KEY); } catch { /* storage blocked: the form starts empty */ }
    const b = decodeBirth(token);
    if (!b) return;
    setMe({ name: b.name === "You" ? "" : b.name, birth_date: b.date, birth_time: b.time, birth_place: b.place, latitude: b.latitude, longitude: b.longitude, timezone: b.timezone });
    setFromChart(true);
  }, []);
  const upgrade = (
    <div className="fc-upgrade">
      <a className="btn hot-pink fc-tea" href={fullHref}>{fullCta}</a>
      <p className="hint">{offerNote}</p>
    </div>
  );

  async function save() {
    if (!res?.token) return;
    try { localStorage.setItem(KEY, JSON.stringify({ token: res.token, at: Date.now() })); } catch { /* private mode: saving still works signed in */ }
    if (!signedIn) { location.href = `/login?next=${encodeURIComponent("/reveal/save")}`; return; }
    setSaving(true); setMsg("");
    const r = await fetch("/api/reveal/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: res.token }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (j.url) { try { localStorage.removeItem(KEY); } catch {} location.href = j.url; return; }
    setSaving(false); setMsg(j.error ?? "That didn't save. Try again.");
  }

  if (!typed) return (
    <div className="who-first">
      <WhoIsThis value={who} heading="What type of synastry?" onChange={v => { setWho(v); setErr(""); }} />
      {err && <p className="error" role="alert">{err}</p>}
      {fromChart && me && <p className="hint">Your chart is ready to compare: {String(me.name || "you")} · {String(me.birth_date)}{me.birth_time ? "" : " · birth time unknown"}.</p>}
      <button type="button" className="btn hot-pink" onClick={() => (who ? setTyped(true) : setErr("Choose Platonic or Romantic first."))}>Continue</button>
      {upgrade}
    </div>
  );
  if (res?.result) {
    const r = res.result;
    return (
      <div className="fc-result" aria-live="polite">
        <p className="type-label">{typeLabel(r.relationship ?? who)}</p>
        <p className="fc-names">{r.you === "You" ? "You" : r.you} + {r.them}</p>
        <p className="fc-kicker">✦ Your first connection{res.used ? " (already revealed on this account)" : ""}</p>
        <h3>{r.you === "You" ? "Your" : `${r.you}'s`} {r.yourPoint} {r.aspect} {r.them}&apos;s {r.theirPoint}</h3>
        <p className="fc-orb">Orb {r.orbText}{r.approximate ? " · a birth time is missing, so this was checked across the whole day" : ""}</p>
        <p>{r.line}</p>
        {!res.used && <button type="button" className="btn" disabled={saving} onClick={save}>{saving ? "Saving…" : signedIn ? "Save it to my account" : "Save it: create a free account"}</button>}
        {msg && <p className="error" role="alert">{msg}</p>}
        <p className="hint">Want everything between you two?</p>
        {upgrade}
      </div>
    );
  }
  return (
    <div className="founder-form">
      {res?.none && <p className="notice">No single contact stood out clearly between these two charts. Try adding a birth time.</p>}
      {!me ? (
        <><p className="who-summary">{typeLabel(who)} <button type="button" className="linklike" onClick={() => setTyped(false)}>Change</button></p><h3>Your birth details</h3><BirthForm key="me" endpoint="" submitLabel="Next: their details" initial={draft ?? undefined} onCollect={setMe} /></>
      ) : (
        <>
          <p className="who-summary">{typeLabel(who)} · You: {String(me.name || "you")} · {String(me.birth_date)}{me.birth_time ? "" : " · time unknown"} <button type="button" className="linklike" onClick={() => { setDraft(me); setMe(null); setFromChart(false); }}>Edit</button></p>
          <h3>Their birth details</h3>
          <BirthForm key="them" endpoint="/api/free/reveal" askWho initialWho={who} theirs nameLabel="Their name" submitLabel="Reveal my first connection · Free"
            extra={{ me: JSON.stringify(me) }} onResult={j => setRes(j)} />
        </>
      )}
      {upgrade}
    </div>
  );
}
