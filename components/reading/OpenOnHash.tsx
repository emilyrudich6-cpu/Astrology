"use client";
// Opens the folded section a link points at (e.g. "Learn more in your Deep Dive" → #dd-planet-venus), then scrolls to it
import { useEffect } from "react";

export default function OpenOnHash() {
  useEffect(() => {
    const go = () => {
      // #section, or ?open=section (kept through sign-in, where the #hash is lost)
      const id = decodeURIComponent(location.hash.slice(1)) || new URLSearchParams(location.search).get("open") || "";
      const el = id ? document.getElementById(id) : null;
      if (!el) return;
      for (let n: HTMLElement | null = el; n; n = n.parentElement) if (n instanceof HTMLDetailsElement) n.open = true;
      el.scrollIntoView({ block: "start" });
    };
    go(); window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  return null;
}
