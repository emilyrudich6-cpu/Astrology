"use client";
// The podcast add-on form on a completed Synastry chart: mobile number, consent to one text, then checkout
import { useState } from "react";

export default function PodcastOrder({ readingId, cta }: { readingId: string; cta: string }) {
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <form className="podcast-form" onSubmit={async e => {
      e.preventDefault(); setErr("");
      if (!consent) { setErr("Please agree to one text when your podcast is ready."); return; }
      setBusy(true);
      const r = await fetch("/api/podcast", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ readingId, phone, consent }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (j.url) { location.href = j.url; return; }
      setBusy(false); setErr(j.error ?? "That didn't work. Try again.");
    }}>
      <label htmlFor="podcast-phone">Mobile number for your text</label>
      <input id="podcast-phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="(555) 123-4567" value={phone} onChange={e => setPhone(e.target.value)} />
      <label className="friend-toggle"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
        <span>Text me once when this podcast is ready. Message and data rates may apply.</span></label>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn hot-pink" disabled={busy}>{busy ? "Opening secure checkout…" : cta}</button>
    </form>
  );
}
