"use client";
// Journal: private dated notes inside a saved Synastry, and an optional reflection the author asks for.
// Only the author ever sees this. Saving a note never starts a reflection.
import { useState } from "react";
import { useRouter } from "next/navigation";
import AutoRefresh from "@/components/AutoRefresh";
import type { Note, Reflection } from "@/lib/synastry-journal";

const PROMPT = "What happened, and how did it feel?";
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const niceDay = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default function SynastryJournal({ readingId, notes, reflection, pending, failed, upToDate }: {
  readingId: string; notes: Note[]; reflection: Reflection | null; pending: boolean; failed: boolean; upToDate: boolean;
}) {
  const router = useRouter();
  const [date, setDate] = useState(today());
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ body: "", date: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [started, setStarted] = useState(false);
  const base = `/api/readings/${readingId}/journal`;

  async function call(url: string, method: string, payload?: unknown) {
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    return { ok: !!r?.ok, j };
  }
  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy("add"); setMsg("");
    const { ok, j } = await call(base, "POST", { body, happened_on: date });
    setBusy(null);
    if (!ok) { setMsg(j.error ?? "That note didn't save. Try again."); return; }
    setBody(""); setMsg("Saved."); router.refresh();
  }
  async function save(id: string) {
    setBusy(id); setMsg("");
    const { ok, j } = await call(`${base}/${id}`, "PATCH", { body: draft.body, happened_on: draft.date });
    setBusy(null);
    if (!ok) { setMsg(j.error ?? "That note didn't save. Try again."); return; }
    setEditing(null); router.refresh();
  }
  async function remove(id: string) {
    if (!confirm("Delete this note? This can't be undone.")) return;
    setBusy(id); setMsg("");
    const { ok, j } = await call(`${base}/${id}`, "DELETE");
    setBusy(null);
    if (!ok) { setMsg(j.error ?? "That didn't delete. Try again."); return; }
    router.refresh();
  }
  async function reflect() {
    setBusy("reflect"); setMsg("");
    const { ok, j } = await call(`${base}/reflect`, "POST");
    setBusy(null);
    if (!ok) { setMsg(j.error ?? "That didn't start. Try again."); return; }
    setStarted(true); router.refresh();
  }

  const writing = pending || (started && !upToDate && !failed);
  return (
    <section className="doc-section syn-journal no-print" id="journal" aria-labelledby="journal-h">
      <h2 id="journal-h">Journal</h2>
      <p className="doc-intro">Private to you. The other person never sees your notes, and they aren&apos;t part of anything you share.</p>

      <form className="journal-form" onSubmit={add}>
        <label htmlFor="jn-body">{PROMPT}</label>
        <textarea id="jn-body" rows={3} maxLength={2000} value={body} onChange={e => setBody(e.target.value)} required />
        <div className="journal-row">
          <label htmlFor="jn-date" className="sr-only">Date</label>
          <input id="jn-date" type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} required />
          <button className="btn small" disabled={busy === "add" || !body.trim()}>{busy === "add" ? "Saving…" : "Save note"}</button>
        </div>
      </form>

      {notes.length > 0 && (
        <ul className="journal-notes">
          {notes.map(n => (
            <li key={n.id}>
              {editing === n.id ? (
                <div className="journal-edit">
                  <label htmlFor={`je-${n.id}`} className="sr-only">{PROMPT}</label>
                  <textarea id={`je-${n.id}`} rows={3} maxLength={2000} value={draft.body} onChange={e => setDraft(d => ({ ...d, body: e.target.value }))} />
                  <div className="journal-row">
                    <input type="date" aria-label="Date" value={draft.date} max={today()} onChange={e => setDraft(d => ({ ...d, date: e.target.value }))} />
                    <button type="button" className="btn small" disabled={busy === n.id} onClick={() => save(n.id)}>{busy === n.id ? "Saving…" : "Save"}</button>
                    <button type="button" className="linklike" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="journal-date">{niceDay(n.happened_on)}</p>
                  <p className="journal-body">{n.body}</p>
                  <p className="journal-actions">
                    <button type="button" className="linklike" onClick={() => { setEditing(n.id); setDraft({ body: n.body, date: n.happened_on }); }}>Edit</button>
                    <button type="button" className="linklike" disabled={busy === n.id} onClick={() => remove(n.id)}>Delete</button>
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {notes.length > 0 && !upToDate && (
        <p><button type="button" className="btn hot-pink small" onClick={reflect} disabled={busy === "reflect" || writing}>
          {writing ? "Updating…" : busy === "reflect" ? "Starting…" : "Update with my notes"}
        </button></p>
      )}
      {writing && <><p className="hint" role="status">Reading your notes against your chart. Your report stays as it is meanwhile.</p><AutoRefresh seconds={6} /></>}
      {failed && !writing && <p className="hint" role="status">That update didn&apos;t finish. Your notes and report are unchanged. Try again any time.</p>}
      {msg && <p className="hint" role="status">{msg}</p>}

      {reflection && (
        <div className="doc-callout journal-reflection">
          <h3>What your notes bring into focus</h3>
          <p className="hint">Private to you · based on your most recent notes and {reflection.contact}</p>
          <p>{reflection.reflection}</p>
          <p>{reflection.observation}</p>
          <p><em>{reflection.question}</em></p>
          <p className="doc-fine">For reflection only. Give more weight to what the person says, what they do, and what they follow through on.</p>
        </div>
      )}
    </section>
  );
}
