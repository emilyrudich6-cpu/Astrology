"use client";
// Destiny Connections: North Node, South Node and Vertex tabs, with a "My markers / Their markers" toggle.
// Rows arrive ranked by closeness and already de-duplicated on the server; no birth details are sent here.
import { useState } from "react";

export interface Row { tab: "north" | "south" | "vertex"; point: string; marker: string; orbText: string; generational: boolean; approximate: boolean; mutual: boolean; text: string }
const TABS = [{ key: "north", label: "North Node" }, { key: "south", label: "South Node" }, { key: "vertex", label: "Vertex" }] as const;

export default function DestinyTabs({ name, mine, theirs, vertexNeedsTime }: { name: string; mine: Row[]; theirs: Row[]; vertexNeedsTime: { mine: boolean; theirs: boolean } }) {
  const [tab, setTab] = useState<Row["tab"]>("north");
  const [side, setSide] = useState<"mine" | "theirs">("mine");
  const rows = (side === "mine" ? mine : theirs).filter(r => r.tab === tab);
  const needsTime = tab === "vertex" && (side === "mine" ? vertexNeedsTime.mine : vertexNeedsTime.theirs);
  return (
    <section className="destiny" aria-labelledby="destiny-h">
      <p className="destiny-kicker"><span className="destiny-moon" aria-hidden="true" />Destiny Connections</p>
      <h2 id="destiny-h">Where your fates touch</h2>
      <div className="destiny-toggle" role="group" aria-label="Whose markers">
        <button type="button" aria-pressed={side === "mine"} onClick={() => setSide("mine")}>My markers</button>
        <button type="button" aria-pressed={side === "theirs"} onClick={() => setSide("theirs")}>{name}&apos;s markers</button>
      </div>
      <div className="destiny-tabs" role="tablist">
        {TABS.map(t => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>{t.label}</button>)}
      </div>
      <div role="tabpanel">
        {needsTime ? (
          <p className="destiny-empty">The Vertex needs a reliable birth time{side === "mine" ? " for you" : ` for ${name}`}. Add one to see this tab.</p>
        ) : rows.length === 0 ? (
          <p className="destiny-empty">No contact within 2° of {side === "mine" ? "your" : `${name}'s`} {TABS.find(t => t.key === tab)!.label}. That&apos;s common: these are tight, rare links.</p>
        ) : (
          <ol className="destiny-list">
            {rows.map((r, i) => (
              <li key={`${r.point}-${r.marker}`} className="destiny-card" style={{ ["--i" as string]: i }}>
                <span className="destiny-stars" aria-hidden="true"><i /><b /><i /></span>
                <span className="destiny-body">
                  <strong>{side === "mine" ? `${name}'s ${r.point}` : `Your ${r.point}`} → {side === "mine" ? "your" : `${name}'s`} {r.marker}</strong>
                  <span className="destiny-meta">Conjunct · orb {r.orbText}{r.mutual ? " · mutual" : ""}{r.generational ? " · generational" : ""}{r.approximate ? " · approximate birth time" : ""}</span>
                  <span>{r.text}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="hint"><em>For entertainment and self-reflection.</em></p>
    </section>
  );
}
