"use client";
// "Can friends pin me?" choice, shown at sign-up. Saves as soon as it changes.
import { useState } from "react";

export default function PinConsent({ initial }: { initial: "off" | "friends" }) {
  const [value, setValue] = useState<"off" | "friends">(initial);
  const [status, setStatus] = useState("");
  async function change(next: "off" | "friends") {
    setValue(next);
    setStatus("Saving…");
    const res = await fetch("/api/profile/pin-consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin_consent: next }) });
    setStatus(res.ok ? "Saved" : "Couldn't save that. Try again.");
  }
  return (
    <div className="pin-consent">
      <label htmlFor="pin-consent">Can friends pin you to their profile?</label>
      <select id="pin-consent" value={value} onChange={e => change(e.target.value as "off" | "friends")}>
        <option value="off">No, nobody can pin me</option>
        <option value="friends">Yes, friends I&apos;ve connected with can pin me</option>
      </select>
      <p className="hint" aria-live="polite">{status || "You can change this any time."}</p>
    </div>
  );
}
