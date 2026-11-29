import Link from "next/link";
import InvitedBanner from "@/components/InvitedBanner";
import { BRAND } from "@/lib/config";
import { ONE_TIME_OFFERS, MONTHLY, availability, promoNote, offerNow } from "@/lib/offers";
import NewsletterSignup from "@/components/NewsletterSignup";
import InstallBanner from "@/components/InstallBanner";
import { blackFridayLive, BLACK_FRIDAY, freeDeepDiveLive } from "@/lib/promo";

export const revalidate = 300; // promo labels come down within 5 minutes of an offer ending

export default async function Home() {
  const available = await availability();
  // One promo switch for the whole page: the same Cyber Monday cutoff checkout uses
  const promo = blackFridayLive();
  const freeNote = <span className="hero-note"><mark className="marker">Free through {BLACK_FRIDAY.endsLabel}</mark></span>;
  return (
    <div className="home-stars">
      <InstallBanner />
      <InvitedBanner />
      <section className="wrap hero">
        <div className="hero-copy">
          <h1>You know your Sun sign.</h1>
          <p className="sub">Get to know what the rest of the sky says about you.</p>
          <p className="support">Explore a comprehensive astrological chart based on the sky at the time and place you were born.</p>
          <div className="hero-actions">
            {/* During the promo the basic chart button steps aside (/chart still works); it comes back when the promo ends */}
            {!promo && (
              <div className="hero-cta">
                <Link className="btn primary" href="/chart">Get my basic chart free</Link>
                <span className="hero-note">No account needed</span>
              </div>
            )}
            {available.deepdive && (
              <div className="hero-cta">
                <Link className="btn hot-pink outlined btn-script" href={`/login?next=${encodeURIComponent("/buy/deepdive")}`}>{freeDeepDiveLive() ? "Claim" : "Get"} my astrological Deep Dive</Link>
                {freeDeepDiveLive() && freeNote}
              </div>
            )}
            <div className="hero-cta">
              <Link className="btn hot-pink outlined btn-script btn-wrap" href="/synastry">Synastry · Overlay your chart with someone else&apos;s to see how you connect.</Link>
              {/* The same offer checkout honors: a new account's first Full Synastry is free */}
              {promo && freeNote}
            </div>
          </div>
        </div>
        <div className="hero-side">
          <figure className="hero-art">
            <picture>
              <source srcSet="/art/armillary.webp" type="image/webp" />
              <img src="/art/armillary.jpg" alt="A silver armillary sphere against a violet eclipse" width={598} height={805} />
            </picture>
          </figure>
          <Link className="link-arrow signs-link" href="/signs">Explore all 12 signs →</Link>
        </div>
      </section>

      <section className="wrap block">
        <p className="kicker-italic">And what are those stars saying right now?</p>
        <p className="hint" style={{ maxWidth: "30rem" }}>The planets keep moving after you're born. Your timeline shows when they touch your chart, down to the day.</p>
        <Link className="link-arrow" href="/chart">Check your transits →</Link>
      </section>

      <section className="wrap block plans" id="plans" aria-labelledby="plans-h">
        <h2 id="plans-h">Charts &amp; Plans</h2>
        <div className="plan-card">
          <h3>Charts</h3>
          <ul className="plan-rows">
            {ONE_TIME_OFFERS.map(base => {
              const o = offerNow(base), note = promoNote(o.key), pink = o.key === "synastry" || o.key === "deepdive";
              return o.key === "yearahead" ? (
                <li key={o.key} className="transit-row">
                  <details className="transit-drop">
                    <summary>{o.label}</summary>
                    <p className="plan-blurb">{o.blurb}</p>
                    {available[o.key]
                      ? <Link className="btn small" href={`/login?next=${encodeURIComponent(o.path)}`}>{o.cta} · {o.price}</Link>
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
                    ? <Link className={`btn small${pink ? " hot-pink" : ""}`} href={`/login?next=${encodeURIComponent(o.path)}`}>{o.cta}</Link>
                    : <span className="hint plan-soon">Coming soon</span>}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="plan-card plan-monthly">
          <div className="plan-main">
            <h3>{MONTHLY.label} <span className="best-tag">Best value</span></h3>
            <p className="plan-blurb">{MONTHLY.blurb}</p>
            <p className="hint">Cancel any time.</p>
          </div>
          <p className="plan-price">{MONTHLY.priceLine}</p>
          {available.deep
            ? <Link className="btn small" href={`/login?next=${encodeURIComponent(MONTHLY.path)}`}>{MONTHLY.cta}</Link>
            : <span className="hint plan-soon">Coming soon</span>}
        </div>
        <p className="hint" style={{ marginTop: 18 }}>{!promo && <>Your birth chart is always free: <Link href="/chart">get my free chart</Link>. </>}Members can change or cancel their plan from My Charts. {BRAND.name} is for entertainment and self-reflection.</p>
      </section>

      <section className="wrap block">
        <NewsletterSignup source="home" />
      </section>
    </div>
  );
}
