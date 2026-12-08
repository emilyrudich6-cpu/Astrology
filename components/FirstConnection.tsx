"use client";
// Synastry on /synastry: choose the relationship (one tap opens the birth details), enter both people's details, then
// "Get the Full Tea" opens the full comparison. Comparing is free and unlimited, signed in or not. Saving to My Charts is
// a membership feature: members save directly; everyone else is offered Vertex Point Monthly first.
import { useEffect, useState } from "react";
import Link from "next/link";
import BirthForm from "./BirthForm";
import ComparisonView, { type Preview } from "./ComparisonView";
import { CONNECTIONS, typeLabel, type Connection } from "@/lib/relationship";
import { decodeBirth } from "@/lib/freechart";
import { TIERS } from "@/lib/config";

/** Vertex Point Monthly: the same destination the plans page uses (lib/offers MONTHLY.path) */
const JOIN_PATH = "/dashboard?plan=deep";
const JOIN_PRICE = TIERS.deep.price.replace(" / ", "/");

/** Where the free chart hands its first person to this form: the browser tab only, never the URL */
export const CHART_HANDOFF_KEY = "vp_compare_me";
/** A comparison waiting to be saved; kept through sign-in and joining so the same result can be saved afterwards */
export const PENDING_KEY = "vp_pending_compare";

type Input = { me: Record<string, unknown>; them: Record<string, unknown>; relationship: Connection };

export default function FirstConnection({ signedIn }: { signedIn: boolean }) {
  const [relationship, setRelationship] = useState<Connection | null>(null);
  const [picking, setPicking] = useState(true);
  const [me, setMe] = useState<Record<string, unknown> | null>(null);
  const [meInitial, setMeInitial] = useState<Record<string, any> | undefined>(undefined);
  const [meKey, setMeKey] = useState(0);
  const [themKey, setThemKey] = useState(0);
  const [fromChart, setFromChart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<{ preview: Preview; input: Input } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [offer, setOffer] = useState(false);

  // From a finished free chart: that chart becomes "You" here. It travels in this tab's storage, never in the address.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("from")) return;
    let token: string | null = null;
    try { token = sessionStorage.getItem(CHART_HANDOFF_KEY); } catch { /* storage blocked: the form starts empty */ }
    const b = decodeBirth(token);
    if (!b) return;
    setMeInitial({ name: b.name === "You" ? "" : b.name, birth_date: b.date, birth_time: b.time, birth_place: b.place, latitude: b.latitude, longitude: b.longitude, timezone: b.timezone });
    setMeKey(k => k + 1);
    setFromChart(true);
  }, []);

  function choose(c: Connection) {
    setRelationship(c); setPicking(false); setErr("");
  }

  async function compare(them: Record<string, unknown>) {
    if (!me || !relationship || busy) return;
    setBusy(true); setErr("");
    const input: Input = { me, them, relationship };
    const r = await fetch("/api/free/compare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { setErr(j.error ?? "That didn't run. Check the details and try again."); return; }
    setSaved(null); setMsg("");
    setRes({ preview: j as Preview, input });
  }

  /** Keeps the comparison on this device, then goes where `next` says. The result comes back to save it after sign-in. */
  function keepAndGo(next: string) {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify({ input: res?.input, at: Date.now() })); } catch { /* private mode: the offer still works */ }
    location.href = `/login?next=${encodeURIComponent(next)}`;
  }

  async function save() {
    if (!res) return;
    if (!signedIn) { setOffer(true); return; }
    setSaving(true); setMsg("");
    const r = await fetch("/api/compare/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(res.input) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setSaving(false);
    if (r?.status === 402) { setOffer(true); return; }
    if (!r?.ok) { setMsg(j.error ?? "That didn't save. Try again."); return; }
    setSaved(j.url ?? "/dashboard");
  }

  /** Back to the connection choice with the same visitor's details; the other person starts fresh. */
  function compareAnother() {
    setRes(null); setSaved(null); setMsg(""); setErr("");
    setRelationship(null); setPicking(true); setThemKey(k => k + 1);
  }

  if (res) {
    return (
      <div className="founder-form">
        <ComparisonView res={res.preview} heading={`${typeLabel(res.preview.relationship)} · ${res.input.me.name ? String(res.input.me.name) : "You"} + ${String(res.input.them.name || "them")}`}>
          <div className="duo-cta">
            {saved ? (
              <p className="notice" role="status">Saved to My Charts. <Link href={saved}>Open it</Link></p>
            ) : (
              <button type="button" className="btn primary hot-pink" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save to account"}</button>
            )}
            {msg && <p className="error" role="alert">{msg}</p>}
            <p className="hint"><button type="button" className="linklike" onClick={compareAnother}>Compare another pair</button></p>
          </div>
        </ComparisonView>
        {offer && (
          <div className="rel-sheet-layer">
            <div className="rel-sheet-backdrop" onClick={() => setOffer(false)} aria-hidden="true" />
            <div role="dialog" aria-modal="true" aria-labelledby="save-offer-title" className="rel-sheet">
              <div className="rel-sheet-head">
                <h2 id="save-offer-title" className="rel-sheet-title">Save this to My Charts</h2>
                <button type="button" className="rel-sheet-close" onClick={() => setOffer(false)}>Close</button>
              </div>
              <p className="rel-sheet-note">Vertex Point Monthly saves your chart comparisons to My Charts, with every friend who shares theirs. {JOIN_PRICE}. Close this to keep looking at this comparison.</p>
              <div className="duo-cta">
                <button type="button" className="btn primary hot-pink" onClick={() => keepAndGo(JOIN_PATH)}>Join Vertex Point Monthly</button>
                {!signedIn && <p className="hint">Already a member? <button type="button" className="linklike" onClick={() => keepAndGo("/compare/pending")}>Sign in</button></p>}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const connLabel = CONNECTIONS.find(c => c.value === relationship)?.label ?? "";
  return (
    <div className="founder-form">
      {(picking || !relationship) && (
        <>
          <h3>Choose the relationship</h3>
          <div className="rel-options" role="group" aria-label="Kind of connection">
            {CONNECTIONS.map(c => (
              <button key={c.value} type="button" className="rel-option" data-connection={c.value} onClick={() => choose(c.value)}>
                <span className="rel-option-label">{c.label}</span>
                <span className="rel-option-hint">{c.hint}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {relationship && !picking && (
        <p className="who-summary">Connection: {connLabel} · <button type="button" className="linklike" onClick={() => setPicking(true)}>Change</button></p>
      )}
      {/* Both forms stay mounted while the connection is changed, so the details already entered are kept */}
      <div hidden={!relationship || picking || !!me}>
        <h3>Your birth details</h3>
        {fromChart && <p className="hint">Your chart is ready to compare. Check the details below.</p>}
        <BirthForm key={`me${meKey}`} endpoint="" submitLabel="Next: their details" initial={meInitial} onCollect={d => setMe(d)} />
      </div>
      {me && relationship && !picking && (
        <p className="who-summary">You: {String(me.name || "you")} · {String(me.birth_date)}{me.birth_time ? "" : " · time unknown"} <button type="button" className="linklike" onClick={() => setMe(null)}>Edit</button></p>
      )}
      <div hidden={!relationship || picking || !me}>
        <h3>Their birth details</h3>
        <BirthForm key={`them${themKey}`} endpoint="" theirs nameLabel="Their name" submitLabel={busy ? "Comparing…" : "Get the Full Tea"} onCollect={d => void compare(d)} />
      </div>
      {err && <p className="error" role="alert">{err}</p>}
    </div>
  );
}
