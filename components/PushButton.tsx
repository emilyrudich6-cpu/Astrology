"use client";
import { useEffect, useState } from "react";

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
};

// Browser push notifications (Web Push, /api/push). Not SMS: every message here names the browser as the channel.
export default function PushButton({ vapidKey, label = "Turn on browser notifications" }: { vapidKey: string; label?: string }) {
  const [state, setState] = useState<"checking" | "unsupported" | "ios-install" | "off" | "on" | "blocked">("checking");
  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setState(ios && !standalone ? "ios-install" : "unsupported"); return; }
    if (Notification.permission === "denied") { setState("blocked"); return; }
    navigator.serviceWorker.register("/sw.js").then(async reg => {
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    });
  }, []);

  async function enable() {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { setState("blocked"); return; }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidKey) });
      const r = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });
      setState(r.ok ? "on" : "off");
    } catch { setState("unsupported"); }
  }

  if (!vapidKey) return <p className="hint">Browser notifications aren't switched on for this site yet. You'll still get an email.</p>;
  if (state === "on") return <p className="hint" role="status">Browser notifications are on for this device.</p>;
  if (state === "blocked") return <p className="hint" role="status">Browser notifications are blocked for this site. To get them, allow notifications for vertexpoint.talk in your browser settings, then reload. You'll still get an email.</p>;
  if (state === "ios-install") return <p className="hint">On iPhone, browser notifications need the site on your home screen: tap Share, then Add to Home Screen, open it from there and come back here.</p>;
  if (state === "unsupported") return <p className="hint">This browser can't show notifications. You'll still get an email.</p>;
  return <button className="btn hot-pink alerts-btn" disabled={state === "checking"} onClick={enable}>{label}</button>;
}
