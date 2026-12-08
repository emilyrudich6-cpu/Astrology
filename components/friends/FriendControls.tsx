"use client";
// The small interactive parts of Friends: invite link, accepting, per-friend permissions, removing, and comparing.
import { useState } from "react";
import { useRouter } from "next/navigation";
import RelationshipSheet from "../RelationshipSheet";
import type { Connection } from "@/lib/relationship";

async function post(body: object): Promise<{ ok?: boolean; url?: string; error?: string }> {
  const r = await fetch("/api/friendships", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return r ? await r.json().catch(() => ({ error: "Something went wrong. Try again." })) : { error: "Check your connection and try again." };
}

export function ShareInvite({ link }: { link: string }) {
  const [msg, setMsg] = useState("");
  async function share() {
    const text = "Add me on Vertex Point so we can compare our charts:";
    if (navigator.share) { try { await navigator.share({ title: "Vertex Point", text, url: link }); return; } catch { /* closed the share sheet */ } }
    try { await navigator.clipboard.writeText(link); setMsg("Link copied."); } catch { setMsg("Copy the link above."); }
  }
  return (
    <div className="friend-invite">
      <input readOnly value={link} aria-label="Your invite link" onFocus={e => e.currentTarget.select()} />
      <button type="button" className="btn small" onClick={share}>Share my invite</button>
      {msg && <p className="hint" role="status">{msg}</p>}
    </div>
  );
}

export function AcceptInvite({ code }: { code: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <button type="button" className="btn primary" disabled={busy} onClick={async () => {
        setBusy(true); setErr("");
        const j = await post({ action: "accept", code });
        if (j.url) { location.href = j.url; return; }
        setBusy(false); setErr(j.error ?? "That didn't work. Try again.");
      }}>{busy ? "Adding…" : "Accept and add friend"}</button>
      {err && <p className="error" role="alert">{err}</p>}
    </>
  );
}

export function PermissionToggle({ friendId, field, initial, label, hint }: { friendId: string; field: "compare_allowed" | "share_today" | "natal_context_allowed"; initial: boolean; label: string; hint?: string }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <label className="friend-toggle">
      <input type="checkbox" checked={on} disabled={busy} onChange={async e => {
        const next = e.target.checked; setBusy(true); setOn(next);
        const j = await post({ action: "settings", friendId, [field]: next });
        if (!j.ok) setOn(!next);
        setBusy(false); router.refresh();
      }} />
      <span>{label}{hint && <span className="hint"> {hint}</span>}</span>
    </label>
  );
}

export function RemoveFriend({ friendId, name }: { friendId: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <button type="button" className="linklike" disabled={busy} onClick={async () => {
      if (!confirm(`Remove ${name} as a friend? Any charts you two have opened will close.`)) return;
      setBusy(true); await post({ action: "remove", friendId }); router.push("/friends"); router.refresh();
    }}>{busy ? "Removing…" : "Remove friend"}</button>
  );
}

/** Chart comparison with a friend (members): one tap opens "What's the connection?", and the pick starts it. Nothing is charged. */
export function FriendFullSynastry({ friendId, label }: { friendId: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [err, setErr] = useState("");
  async function start(relationship: Connection) {
    setSheet(false); setBusy(true); setErr("");
    const r = await fetch("/api/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product: "synastry", friend_account_id: friendId, relationship }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (j.url) { location.href = j.url; return; }
    setBusy(false); setErr(j.error ?? "Couldn't start it. Try again.");
  }
  return (
    <div className="who-wrap">
      <button type="button" className="btn primary hot-pink" disabled={busy} onClick={() => setSheet(true)}>{busy ? "Starting…" : label}</button>
      {err && <p className="error" role="alert">{err}</p>}
      <RelationshipSheet open={sheet} onPick={start} onClose={() => setSheet(false)} />
    </div>
  );
}
