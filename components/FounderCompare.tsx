"use client";
// "See an example" on /synastry: Emily's chart compared with the visitor's own birth details. No account needed.
// The example is always platonic and has no connection picker: opening it only shows the form.
import { useEffect, useState } from "react";
import Link from "next/link";
import BirthForm from "./BirthForm";
import ComparisonView, { type Preview } from "./ComparisonView";

export default function FounderCompare({ fullCta, fullHref }: { fullCta: string; fullHref: string }) {
  const [open, setOpenState] = useState(false);
  const [res, setRes] = useState<Preview | null>(null);
  const setOpen = (v: boolean) => setOpenState(v);
  // Opened from a link (e.g. the homepage): /synastry?emily=1#founder
  useEffect(() => {
    if (new URLSearchParams(location.search).get("emily") === "1" || location.hash === "#founder") {
      setOpen(true);
      setTimeout(() => document.getElementById("founder")?.scrollIntoView({ block: "start" }), 50);
    }
  }, []);
  // "See an example" → a separate, always-platonic flow with Emily's chart already in (no type picker)
  if (!open) return (
    <div className="founder-teaser">
      <button type="button" className="linklike founder-link" onClick={() => setOpen(true)}>See an example with Emily’s chart</button>
    </div>
  );
  if (!res) return (
    <div className="founder-form bubble">
      <h2>Compare your chart with Emily · Platonic example</h2>
      <p className="support">My chart&apos;s already here. Add yours to see how we&apos;d get along as friends.</p>
      <p className="founder-free">Free, no account needed</p>
      <h3>Your birth details</h3>
      <BirthForm endpoint="/api/free/founder" extra={{ relationship: "platonic" }} submitLabel="Compare with Emily" noTimeHint="You can still compare. Your chart will have a little less detail." onResult={j => setRes(j as Preview)} />
    </div>
  );
  return (
    <ComparisonView res={res} heading="Platonic Synastry · You + Emily">
      <div className="duo-cta">
        <Link className="btn primary hot-pink" href={fullHref}>{fullCta}</Link>
        <p className="hint"><button type="button" className="linklike" onClick={() => setRes(null)}>Change my answer</button></p>
      </div>
    </ComparisonView>
  );
}
