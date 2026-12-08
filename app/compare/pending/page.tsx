"use client";
// After signing in or joining: the comparison the visitor was looking at is saved to My Charts if the account is a member.
import { useEffect, useState } from "react";
import Link from "next/link";

const JOIN_PATH = "/dashboard?plan=deep"; // Vertex Point Monthly (lib/offers MONTHLY.path)

const KEY = "vp_pending_compare";

export default function PendingComparison() {
  const [state, setState] = useState<{ kind: "working" } | { kind: "none" } | { kind: "signin" } | { kind: "join" } | { kind: "error"; text: string }>({ kind: "working" });

  useEffect(() => {
    let pending: { input?: unknown } | null = null;
    try { pending = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { pending = null; }
    if (!pending?.input) { setState({ kind: "none" }); return; }
    fetch("/api/compare/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pending.input) })
      .then(async r => {
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) return setState({ kind: "signin" });
        if (r.status === 402) return setState({ kind: "join" }); // keeps the comparison for after joining
        if (!r.ok || !j.url) return setState({ kind: "error", text: j.error ?? "That didn't save. Try again." });
        try { localStorage.removeItem(KEY); } catch { /* nothing to clean up */ }
        location.replace(j.url);
      })
      .catch(() => setState({ kind: "error", text: "Check your connection and try again." }));
  }, []);

  return (
    <section className="narrow" style={{ padding: "48px 22px" }}>
      {state.kind === "working" && <p role="status">Saving your comparison…</p>}
      {state.kind === "none" && <p>Nothing is waiting to be saved. <Link href="/synastry">Compare charts</Link>.</p>}
      {state.kind === "signin" && <p>Sign in to save this comparison. <Link href={`/login?next=${encodeURIComponent("/compare/pending")}`}>Sign in</Link></p>}
      {state.kind === "join" && <p>Saving comparisons to My Charts is part of Vertex Point Monthly. Your comparison is kept here until you join. <Link href={`/login?next=${encodeURIComponent(JOIN_PATH)}`}>Join Vertex Point Monthly</Link></p>}
      {state.kind === "error" && <p role="alert">{state.text}</p>}
    </section>
  );
}
