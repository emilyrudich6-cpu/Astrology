"use client";
import { useState } from "react";
import RelationshipSheet from "./RelationshipSheet";
import type { Connection } from "@/lib/relationship";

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
/** Synastry with someone whose details are already known (a saved friend, or the founder preset): one tap opens
 *  "What's the connection?", and the pick starts the reading or checkout. Nothing is preselected. */
export function CompareStart({ label, friendId, preset }: { label: string; friendId?: string; preset?: string }) {
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  async function start(relationship: Connection) {
    setSheet(false); setBusy(true);
    if (!(await go("/api/buy", { product: "synastry", relationship, ...(friendId ? { friend_id: friendId } : { preset }) }))) setBusy(false);
  }
  return (
    <div className="who-wrap">
      <button type="button" className="btn primary hot-pink" disabled={busy} onClick={() => setSheet(true)}>{busy ? (label.endsWith("Free") ? "Starting your chart…" : OPENING) : label}</button>
      <RelationshipSheet open={sheet} onPick={start} onClose={() => setSheet(false)} />
    </div>
  );
}
export function ManageBillingButton() {
  const [busy, setBusy] = useState(false);
  return <button className="btn ghost small" disabled={busy} onClick={async () => { setBusy(true); if (!(await go("/api/portal"))) setBusy(false); }}>{busy ? "Opening billing…" : "Manage or cancel my plan"}</button>;
}
