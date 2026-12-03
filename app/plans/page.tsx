import Link from "next/link";
import type { Metadata } from "next";
import { BRAND, TIERS, MONTHLY_TERMS } from "@/lib/config";
import { ONE_TIME_OFFERS, MONTHLY, availability, viewerPrice } from "@/lib/offers";
import { currentUser } from "@/lib/supabase";
import { PODCAST_COPY, podcastReady } from "@/lib/podcast";

export const metadata: Metadata = { title: "Charts & Plans" };
// Prices depend on who's looking (a signed-in account sees Free only while it can still claim it), so this is per request
export const dynamic = "force-dynamic";

export default async function Plans() {
  const user = await currentUser().catch(() => null);
  const [available, synastry, deepdive, podcastOn] = await Promise.all([availability(), viewerPrice("synastry", user?.id), viewerPrice("deepdive", user?.id), podcastReady().catch(() => false)]);
  const view = { synastry, deepdive } as const;

  return (
    <section className="wrap block plans" aria-labelledby="plans-heading">
      <h1 id="plans-heading">Charts &amp; Plans</h1>
      <div className="plan-card">
        <h2>Charts</h2>
        <ul className="plan-rows">
          {ONE_TIME_OFFERS.map(o => {
            if (o.key === "yearahead") return (
              <li key={o.key} className="transit-row">
                <details className="transit-drop">
                  {/* The closed row names the product and its price, so it can't be mistaken for Monthly or the Deep Dive timeline */}
                  <summary>{o.label} <span className="transit-price">· {o.price} one time</span></summary>
                  <p className="plan-blurb">{o.blurb}</p>
                  {available[o.key]
                    ? <Link className="btn small hot-pink" href={`/login?next=${encodeURIComponent(o.path)}`}>{o.cta} · {o.price}</Link>
                    : <span className="hint plan-soon">Coming soon</span>}
                </details>
              </li>
            );
            const v = view[o.key as "synastry" | "deepdive"];
            return (
              <li key={o.key}>
                <div className="plan-main">
                  <p className={`plan-name${o.key === "deepdive" ? " plan-pink" : ""}`}>{o.label}</p>
                  <p className="plan-blurb">{o.blurb}{o.key === "synastry" && <> <Link href="/synastry?example=1#example">See an example</Link></>}{o.key === "deepdive" && <> <Link href="/deep-dive">See an example</Link></>}</p>
                </div>
                {/* One pricing line: what this viewer would pay, with the promo beside it only when it applies to them */}
                <p className="plan-price">{v.free ? <><s>{o.price}</s> Free</> : o.price}{v.note && <> <mark className="marker plan-promo">{v.note}</mark></>}</p>
                {available[o.key]
                  ? <Link className="btn small hot-pink" href={`/login?next=${encodeURIComponent(o.path)}`}>{v.cta}{v.free && o.key === "synastry" ? " · Free" : ""}</Link>
                  : <span className="hint plan-soon">Coming soon</span>}
              </li>
            );
          })}
          {podcastOn && (
            <li>
              <div className="plan-main">
                <p className="plan-blurb">{PODCAST_COPY}</p>
              </div>
              <Link className="btn small hot-pink" href={`/login?next=${encodeURIComponent("/dashboard")}`}>Pick a Synastry chart</Link>
            </li>
          )}
        </ul>
      </div>
      <div className="plan-card plan-monthly">
        <div className="plan-main">
          <h2>{MONTHLY.label}</h2>
          <ul className="doc-list plan-perks">{TIERS.deep.perks.map(x => <li key={x}>{x}</li>)}</ul>
          <p className="hint">{MONTHLY_TERMS}</p>
        </div>
        {available.deep
          ? <Link className="btn small hot-pink monthly-cta" href={`/login?next=${encodeURIComponent(MONTHLY.path)}`}>{MONTHLY.cta} · {MONTHLY.priceLine}</Link>
          : <><p className="plan-price">{MONTHLY.priceLine}</p><span className="hint plan-soon">Coming soon</span></>}
      </div>
      <p className="hint" style={{ marginTop: 18 }}>Your birth chart is always free, no account needed: <Link href="/chart">get my free chart</Link>. {BRAND.name} is for entertainment and self-reflection.</p>
    </section>
  );
}
