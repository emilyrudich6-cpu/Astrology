"use client";
// My Charts by person: pinned people first, then All saved charts, then (on request) hidden ones to restore.
// Every comparison and its extras (Shared fixed stars, private notes, any podcast) sit under that person.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PersonGroup } from "@/lib/chart-people";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function PeopleCharts({ pinned, others, hidden, prefs }: { pinned: PersonGroup[]; others: PersonGroup[]; hidden: PersonGroup[]; prefs: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [msg, setMsg] = useState("");
  async function act(key: string, action: "pin" | "unpin" | "hide" | "restore") {
    setBusy(key + action); setMsg("");
    const r = await fetch("/api/chart-prefs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, action }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(null);
    if (!r?.ok) { setMsg(j.error ?? "That didn't work. Try again."); return; }
    router.refresh();
  }
  const card = (g: PersonGroup, place: "pinned" | "others" | "hidden") => (
    <li key={g.key} className={`person-card${g.pinned ? " is-pinned" : ""}`}>
      <div className="person-head">
        <h4>{g.pinned && <span aria-hidden="true" className="pin-mark">✦ </span>}{g.name}<span className="hint"> · {g.kind === "friend" ? "friend on Vertex Point" : "saved chart"}</span></h4>
        {prefs && (
          <div className="person-actions">
            {place === "hidden"
              ? <button type="button" className="linklike" disabled={!!busy} onClick={() => act(g.key, "restore")}>Restore to dashboard</button>
              : <>
                  <button type="button" className="linklike" disabled={!!busy} onClick={() => act(g.key, g.pinned ? "unpin" : "pin")}>{g.pinned ? "Unpin" : "Pin to top"}</button>
                  <button type="button" className="linklike" disabled={!!busy} onClick={() => act(g.key, "hide")}>Hide from dashboard</button>
                </>}
          </div>
        )}
      </div>
      {g.comparisons.length ? (
        <ul className="person-comparisons">{g.comparisons.map(c => (
          <li key={c.id}>
            <Link href={c.href ?? `/reading/${c.id}`}><span className="t">{c.mode} Synastry{c.href ? " · free first connection" : ""}</span><span className="d">{day(c.delivered)}</span></Link>
            {!c.href && (
              <p className="person-extras">
                <Link href={`/reading/${c.id}#syn-stars`}>Shared fixed stars</Link>
                <Link href={`/reading/${c.id}#journal`}>{c.notes ? `Private notes (${c.notes})` : "Private notes"}</Link>
              </p>
            )}
          </li>
        ))}</ul>
      ) : <p className="hint">No Synastry yet. <Link href={`/buy/synastry${g.key.startsWith("person:") ? `?friend=${g.key.slice(7)}` : ""}`}>Compare charts</Link></p>}
    </li>
  );
  if (!pinned.length && !others.length && !hidden.length) return null;
  return (
    <section className="people-charts" id="people" aria-labelledby="people-h">
      <h3 id="people-h">People</h3>
      {pinned.length > 0 && <><p className="people-sub">Pinned</p><ul className="person-list">{pinned.map(g => card(g, "pinned"))}</ul></>}
      {others.length > 0 && <><p className="people-sub">All saved charts</p><ul className="person-list">{others.map(g => card(g, "others"))}</ul></>}
      {prefs && hidden.length > 0 && (
        <p><button type="button" className="linklike" onClick={() => setShowHidden(s => !s)} aria-expanded={showHidden}>{showHidden ? "Hide hidden charts" : `Show hidden charts (${hidden.length})`}</button></p>
      )}
      {showHidden && <ul className="person-list hidden-people">{hidden.map(g => card(g, "hidden"))}</ul>}
      {msg && <p className="hint" role="status">{msg}</p>}
    </section>
  );
}
