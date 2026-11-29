"use client";
import { useState } from "react";
import WhoIsThis from "./WhoIsThis";

/** Returns true when the browser is on its way to Stripe (keep the button in its "opening" state) */
async function go(url: string, body?: object): Promise<boolean> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (j.url) { location.href = j.url; return true; }
  alert(j.error ?? "Couldn't open checkout. Check your connection and try again.");
  return false;
}
const OPENING = "Opening secure checkout…";
export function CheckoutButton({ tier, label, interval = "month", ghost }: { tier: string; label: string; interval?: "month" | "year"; ghost?: boolean }) {
  const [busy, setBusy] = useState(false);
  return <button className={ghost ? "btn ghost" : "btn hot-pink"} disabled={busy} onClick={async () => { setBusy(true); if (!(await go("/api/checkout", { tier, interval }))) setBusy(false); }}>{busy ? OPENING : label}</button>;
}
export function BuyButton({ product, label, friendId, preset, className }: { product: string; label: string; friendId?: string; preset?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const body = friendId ? { product, friend_id: friendId } : preset ? { product, preset } : { product };
  return <button className={className ?? (friendId || preset ? "btn primary hot-pink" : "btn hot-pink")} disabled={busy} onClick={async () => { setBusy(true); if (!(await go("/api/buy", body))) setBusy(false); }}>{busy ? (label.endsWith("Free") ? "Starting your chart…" : OPENING) : label}</button>;
}
/** Synastry with someone whose details are already known (a saved friend, or the founder preset):
 *  asks "Who is this to you?" first, then starts the reading or checkout. */
export function CompareStart({ label, friendId, preset, initialWho }: { label: string; friendId?: string; preset?: string; initialWho?: string | null }) {
  const [who, setWho] = useState<string | null>(initialWho ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function start() {
    if (!who) { setErr("Choose Platonic or Romantic first."); return; }
    setBusy(true); setErr("");
    if (!(await go("/api/buy", { product: "synastry", relationship: who, ...(friendId ? { friend_id: friendId } : { preset }) }))) setBusy(false);
  }
  return (
    <div className="who-wrap">
      <WhoIsThis value={who} onChange={v => { setWho(v); setErr(""); }} disabled={busy} />
      {err && <p className="error" role="alert">{err}</p>}
      <button type="button" className="btn primary hot-pink" disabled={busy} onClick={start}>{busy ? (label.endsWith("Free") ? "Starting your chart…" : OPENING) : label}</button>
    </div>
  );
}
export function ManageBillingButton() {
  const [busy, setBusy] = useState(false);
  return <button className="btn ghost small" disabled={busy} onClick={async () => { setBusy(true); if (!(await go("/api/portal"))) setBusy(false); }}>{busy ? "Opening billing…" : "Manage or cancel my plan"}</button>;
}
