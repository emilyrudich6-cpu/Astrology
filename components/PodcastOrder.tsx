"use client";
// The podcast order button on a completed Synastry chart: holds a spot, then opens Stripe Checkout.
// Delivery is by email to the account's address, so nothing else is asked for.
import { useState } from "react";

export default function PodcastOrder({ readingId, cta }: { readingId: string; cta: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <form className="podcast-form" onSubmit={async e => {
      e.preventDefault(); setErr(""); setBusy(true);
      const r = await fetch("/api/podcast", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ readingId }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (j.url) { location.href = j.url; return; }
      setBusy(false); setErr(j.error ?? "That didn't work. Try again.");
    }}>
      <button className="btn hot-pink" disabled={busy}>{busy ? "Opening secure checkout…" : cta}</button>
      {err && <p className="error" role="alert">{err}</p>}
    </form>
  );
}
