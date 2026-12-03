"use client";
// Admin: paid podcast orders. Paste the finished file's https link to make it playable and send the one ready notice (email, plus a text when set up).
import { useState } from "react";

type Order = { id: string; reading_id: string; audio_url: string | null; texted_at: string | null; created_at: string };
export default function AdminPodcast({ orders }: { orders: Order[] }) {
  const [msg, setMsg] = useState<Record<string, string>>({});
  if (!orders.length) return <p className="hint">No paid podcast orders yet.</p>;
  return (
    <ul className="admin-podcast">{orders.map(o => (
      <li key={o.id}>
        <a href={`/reading/${o.reading_id}`}>Chart</a> · ordered {new Date(o.created_at).toLocaleDateString()} · {o.texted_at ? "ready notice sent" : o.audio_url ? "audio attached, notice not sent" : "waiting for audio"}
        <form onSubmit={async e => {
          e.preventDefault();
          const audioUrl = (e.currentTarget.elements.namedItem("u") as HTMLInputElement).value;
          const r = await fetch("/api/admin/podcast", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderId: o.id, audioUrl }) });
          const j = await r.json().catch(() => ({}));
          setMsg(m => ({ ...m, [o.id]: j.ok ? (j.emailed ? `Attached and emailed${j.texted ? " and texted" : ""}.` : "Attached, but no email went out (the notice was already sent, or RESEND_API_KEY isn't set).") : j.error ?? "Failed." }));
        }}>
          <input name="u" type="url" placeholder="https://…/podcast.mp3" defaultValue={o.audio_url ?? ""} required />
          <button className="btn small">Attach and notify</button>
        </form>
        {msg[o.id] && <p className="hint">{msg[o.id]}</p>}
      </li>
    ))}</ul>
  );
}
