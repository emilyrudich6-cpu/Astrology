import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/config";
import { ONE_TIME_OFFERS, MONTHLY, availability, promoNote, offerNow } from "@/lib/offers";
import { blackFridayLive } from "@/lib/promo";

export const metadata: Metadata = { title: "Charts & Plans" };
export const revalidate = 300;

export default async function Plans() {
  const available = await availability();
  const promo = blackFridayLive();

  return (
    <section className="wrap block plans" aria-labelledby="plans-heading">
      <h1 id="plans-heading">Charts &amp; Plans</h1>
      <div className="plan-card">
        <h2>Charts</h2>
        <ul className="plan-rows">
          {ONE_TIME_OFFERS.map(base => {
            const o = offerNow(base), note = promoNote(o.key);
            return o.key === "yearahead" ? (
              <li key={o.key} className="transit-row">
                <details className="transit-drop">
                  <summary>{o.label}</summary>
                  <p className="plan-blurb">{o.blurb}</p>
                  {available[o.key]
                    ? <Link className="btn small hot-pink" href={`/login?next=${encodeURIComponent(o.path)}`}>{o.cta} · {o.price}</Link>
                    : <span className="hint plan-soon">Coming soon</span>}
                </details>
              </li>
            ) : (
              <li key={o.key}>
                <div className="plan-main">
                  <p className={`plan-name${o.key === "deepdive" ? " plan-pink" : ""}`}>{o.label}</p>
                  <p className="plan-blurb">{o.blurb}{o.key === "synastry" && <> <Link href="/synastry?example=1#example">See an example</Link></>}{o.key === "deepdive" && <> <Link href="/deep-dive">See an example</Link></>}</p>
                </div>
                {/* One pricing line: the regular price from checkout, with the promo beside it while it runs */}
                <p className="plan-price">{base.price}{note && <> <mark className="marker plan-promo">{note}</mark></>}</p>
                {available[o.key]
                  ? <Link className="btn small hot-pink" href={`/login?next=${encodeURIComponent(o.path)}`}>{o.cta}</Link>
                  : <span className="hint plan-soon">Coming soon</span>}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="plan-card plan-monthly">
        <div className="plan-main">
          <h2>{MONTHLY.label}</h2>
          <p className="plan-blurb">{MONTHLY.blurb}</p>
          <p className="hint">Cancel any time.</p>
        </div>
        {available.deep
          ? <Link className="btn small hot-pink monthly-cta" href={`/login?next=${encodeURIComponent(MONTHLY.path)}`}>{MONTHLY.cta} · {MONTHLY.priceLine}</Link>
          : <><p className="plan-price">{MONTHLY.priceLine}</p><span className="hint plan-soon">Coming soon</span></>}
      </div>
      <p className="hint" style={{ marginTop: 18 }}>{!promo && <>Your birth chart is always free: <Link href="/chart">get my free chart</Link>. </>}Members can change or cancel their plan from My Charts. {BRAND.name} is for entertainment and self-reflection.</p>
    </section>
  );
}
