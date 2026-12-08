"use client";
// A member-only feature for free users: tapping it opens a small, dismissible offer that names the feature.
// Members (and any free action) never see this; they get the link as before.
import { useState } from "react";
import Link from "next/link";

export default function MemberFeature({ feature, label, joinPath, price, terms, perks }: {
  feature: string; label: string; joinPath: string; price: string; terms: string; perks: string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="linklike" onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <div className="member-offer-backdrop" onClick={() => setOpen(false)}>
          <div className="member-offer" role="dialog" aria-modal="true" aria-labelledby="member-offer-title" onClick={e => e.stopPropagation()}>
            <h3 id="member-offer-title">Explore your {feature} with Vertex Point Monthly.</h3>
            <p className="plan-price">{price}</p>
            <p className="hint">{terms}</p>
            <details>
              <summary>What&apos;s included?</summary>
              <ul>{perks.map(x => <li key={x}>{x}</li>)}</ul>
            </details>
            <div className="member-offer-actions">
              <Link className="btn small member-join" href={`/login?next=${encodeURIComponent(joinPath)}`}>Join monthly</Link>
              <button type="button" className="linklike" onClick={() => setOpen(false)}>Maybe later</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
