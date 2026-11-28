"use client";
// Homepage install banner: slides down from the top as soon as the homepage opens in a browser, on every visit.
// The X hides it for this visit only (nothing is stored), so it's back the next time the homepage opens.
// Hidden when the site is already running from the home screen (see .install-banner in globals.css).
import { useEffect, useState } from "react";
import { detectDevice, installSteps, Device } from "./KeepHandy";

type InstallPrompt = Event & { prompt: () => Promise<void> };

export default function InstallBanner() {
  const [closed, setClosed] = useState(false);
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const [native, setNative] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    setDevice(detectDevice());
    // Chrome and Android offer their own install prompt; use it when it's there, the steps otherwise
    const grab = (e: Event) => { e.preventDefault(); setNative(e as InstallPrompt); };
    window.addEventListener("beforeinstallprompt", grab);
    return () => window.removeEventListener("beforeinstallprompt", grab);
  }, []);
  if (closed) return null;
  async function add() {
    if (native) { await native.prompt().catch(() => {}); setNative(null); return; }
    setOpen(o => !o);
  }
  return (
    <div className="install-banner" role="region" aria-label="Get the app">
      <div className="install-row">
        <img src="/apple-touch-icon.png" alt="" width={36} height={36} className="install-icon" />
        <p className="install-title">Download the Vertex Point app</p>
        <button type="button" className="btn small install-btn" aria-expanded={open} onClick={add}>Add to Home Screen</button>
        <button type="button" className="install-x" aria-label="Close" onClick={() => setClosed(true)}>×</button>
      </div>
      {open && <p className="install-steps" role="status">{installSteps(device, "Vertex Point")}</p>}
    </div>
  );
}
