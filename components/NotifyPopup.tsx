"use client";
// Browser notifications (Web Push, /api/push), offered in a dismissible pop-up instead of a large inline panel.
// The browser's permission request appears only after the member taps "Turn on" here. "Not now" is remembered on this
// device. Every message names the browser as the channel: these are not texts.
import { useEffect, useId, useRef, useState } from "react";

type State = "checking" | "unsupported" | "ios-install" | "off" | "on" | "blocked";
const DISMISS_KEY = "vp_notify_dismissed";

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
};

const readDismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; } };
const writeDismissed = () => { try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* private mode: it will ask again next visit */ } };

export default function NotifyPopup({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const titleId = useId();
  const bodyId = useId();
  const primary = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  // Work out the state once: unsupported browsers, iPhone outside the Home Screen, blocked, already on, or off
  useEffect(() => {
    setDismissed(readDismissed());
    if (!vapidKey) { setState("unsupported"); return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setState(ios && !standalone ? "ios-install" : "unsupported"); return; }
    if (Notification.permission === "denied") { setState("blocked"); return; }
    navigator.serviceWorker.register("/sw.js").then(async reg => {
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    }).catch(() => setState("unsupported"));
  }, [vapidKey]);

  // Open once, only when the member could still act on it and has not said no on this device
  useEffect(() => {
    if (!dismissed && (state === "off" || state === "ios-install")) setOpen(true);
  }, [state, dismissed]);

  // Keyboard: focus moves into the pop-up, Escape closes it, and focus returns to the reopen button once it is back on screen
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      primary.current?.focus();
      const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } };
      document.addEventListener("keydown", key);
      return () => document.removeEventListener("keydown", key);
    }
    if (wasOpen.current) { wasOpen.current = false; trigger.current?.focus(); }
  }, [open]);

  function close() {
    setOpen(false);
    setMsg("");
  }
  function notNow() {
    writeDismissed();
    setDismissed(true);
    close();
  }

  /** The only place the browser's permission request is made: from this button */
  async function enable() {
    setBusy(true); setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm === "denied") { setState("blocked"); setBusy(false); return; }
      if (perm !== "granted") { setMsg("Not turned on yet. You can try again any time."); setBusy(false); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidKey) });
      const r = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });
      if (r.ok) { setState("on"); setMsg("Browser notifications are on for this device."); }
      else setMsg("That didn't save. Try again.");
    } catch {
      setMsg("This browser couldn't turn notifications on. You'll still get an email.");
    }
    setBusy(false);
  }

  if (state === "checking") return null;
  const copy = copyFor(state);
  return (
    <>
      {open && copy && (
        <div role="dialog" aria-labelledby={titleId} aria-describedby={bodyId} className="notify-pop">
          <h2 id={titleId} className="notify-title">{copy.title}</h2>
          <p id={bodyId} className="notify-body">{copy.body}</p>
          {msg && <p className="notify-msg" role="status">{msg}</p>}
          <div className="notify-actions">
            {state === "off" ? (
              <>
                <button ref={primary} type="button" className="btn hot-pink" disabled={busy} onClick={enable}>{busy ? "Turning on…" : "Turn on"}</button>
                <button type="button" className="btn ghost" disabled={busy} onClick={notNow}>Not now</button>
              </>
            ) : state === "ios-install" ? (
              <button ref={primary} type="button" className="btn hot-pink" onClick={notNow}>Got it</button>
            ) : (
              <button ref={primary} type="button" className="btn" onClick={close}>{state === "on" ? "Done" : "Close"}</button>
            )}
          </div>
        </div>
      )}
      {!open && (
        <p className="notify-reopen">
          <button ref={trigger} type="button" className="linklike" onClick={() => setOpen(true)}>
            {state === "on" ? "Browser notifications: on for this device" : "Browser notifications"}
          </button>
        </p>
      )}
    </>
  );
}

function copyFor(state: State): { title: string; body: string } | null {
  switch (state) {
    case "off":
      return { title: "Turn on browser notifications?", body: "Get a notification on this device when a chart or your Month Ahead is ready. These come from your browser, not by text, and you can turn them off in your browser settings." };
    case "ios-install":
      return { title: "Add Vertex Point to your Home Screen", body: "On iPhone, notifications need the site on your Home Screen: tap Share, then Add to Home Screen, open it from there and come back here." };
    case "blocked":
      return { title: "Notifications are blocked", body: "Allow notifications for this site in your browser settings, then reload. You'll still get an email." };
    case "unsupported":
      return { title: "Notifications aren't available here", body: "Browser notifications aren't switched on for this site, or this browser can't show them. You'll still get an email." };
    case "on":
      return { title: "Notifications are on", body: "You'll get a browser notification on this device when a chart or your Month Ahead is ready." };
    default:
      return null;
  }
}
