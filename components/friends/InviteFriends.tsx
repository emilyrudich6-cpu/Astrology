"use client";
// Invite friends: "Choose from contacts" (the phone's own contact picker, where the browser has one) plus manual entry.
// Numbers never leave the device: the invite opens in the visitor's own Messages app with their invite link.
import { useEffect, useState } from "react";

const MESSAGE = "Add me on Vertex Point so we can compare our charts:";
const smsHref = (tel: string, link: string) => `sms:${tel.replace(/[^\d+]/g, "")}${/iPhone|iPad|iPod/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(`${MESSAGE} ${link}`)}`;

export default function InviteFriends({ link }: { link: string }) {
  const [picker, setPicker] = useState(false);
  const [manual, setManual] = useState(false);
  const [tel, setTel] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { setPicker("contacts" in navigator && "ContactsManager" in window); }, []);

  async function choose() {
    setMsg("");
    if (picker) {
      try {
        const [c] = await (navigator as any).contacts.select(["name", "tel"], { multiple: false });
        const number = c?.tel?.[0];
        if (number) { location.href = smsHref(number, link); return; }
        setMsg("That contact has no phone number. Enter one below instead."); setManual(true); return;
      } catch { return; } // closed the picker
    }
    // iPhone and desktop browsers can't open contacts: the share sheet lets them pick a person in Messages instead
    if (navigator.share) { try { await navigator.share({ text: MESSAGE, url: link }); return; } catch { return; } }
    setManual(true); setMsg("This browser can't open your contacts. Enter a number below, or copy your link.");
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setMsg("Invite link copied."); } catch { setMsg("Copy the link above."); }
  }
  return (
    <div className="invite-friends">
      <input readOnly value={link} aria-label="Your invite link" onFocus={e => e.currentTarget.select()} />
      <div className="invite-row">
        <button type="button" className="btn hot-pink" onClick={choose}>Choose from contacts</button>
        <button type="button" className="btn ghost small" onClick={() => setManual(m => !m)} aria-expanded={manual}>Enter manually</button>
        <button type="button" className="linklike" onClick={copy}>Copy link</button>
      </div>
      {manual && (
        <form className="invite-manual" onSubmit={e => { e.preventDefault(); if (tel.replace(/\D/g, "").length >= 7) location.href = smsHref(tel, link); else setMsg("Enter a full phone number."); }}>
          <label htmlFor="inv-tel" className="sr-only">Friend's phone number</label>
          <input id="inv-tel" type="tel" inputMode="tel" autoComplete="off" placeholder="Their phone number" value={tel} onChange={e => setTel(e.target.value)} />
          <button className="btn small">Text the invite</button>
        </form>
      )}
      {msg && <p className="hint" role="status">{msg}</p>}
      <p className="hint">Your invite opens in your own Messages app. Vertex Point never sees the number.</p>
    </div>
  );
}
