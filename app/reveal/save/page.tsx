"use client";
// After signup or sign-in: save the guest's First Connection to the account, then show it
import { useEffect, useState } from "react";

export default function SaveReveal() {
  const [msg, setMsg] = useState("Saving your first connection…");
  useEffect(() => {
    let token: string | null = null;
    try { token = JSON.parse(localStorage.getItem("vp_first_connection") ?? "null")?.token ?? null; } catch { token = null; }
    if (!token) { location.replace("/reveal"); return; }
    fetch("/api/reveal/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) })
      .then(r => r.json()).then(j => {
        if (j.url) { try { localStorage.removeItem("vp_first_connection"); } catch {} location.replace(j.url); }
        else setMsg(j.error ?? "That didn't save. Go back and try again.");
      }).catch(() => setMsg("Check your connection and try again."));
  }, []);
  return <section className="narrow" style={{ padding: "48px 22px" }}><p role="status">{msg}</p></section>;
}
