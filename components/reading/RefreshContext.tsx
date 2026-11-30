"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Refresh a saved Synastry with newly available natal context. Free, and the current report stays put meanwhile. */
export default function RefreshContext({ id }: { id: string }) {
  const [state, setState] = useState<"idle" | "busy" | "started" | "current" | "error">("idle");
  const [msg, setMsg] = useState("");
  const router = useRouter();
  async function go() {
    setState("busy"); setMsg("");
    const r = await fetch(`/api/readings/${id}/refresh-context`, { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState("error"); setMsg(j.error ?? "That didn't start. Try again."); return; }
    if (j.upToDate) { setState("current"); return; }
    setState("started");
    setTimeout(() => router.refresh(), 60000);
  }
  return (
    <div className="refresh-context no-print">
      {state === "started" ? <p className="hint" role="status">Updating the interpretation. This version stays here until the new one is ready, usually within a couple of minutes. Free.</p>
        : state === "current" ? <p className="hint" role="status">This Synastry already uses everything available.</p>
        : <button type="button" className="btn small" onClick={go} disabled={state === "busy"}>{state === "busy" ? "Starting…" : "Update with natal context · Free"}</button>}
      {msg && <p className="error" role="alert">{msg}</p>}
    </div>
  );
}
