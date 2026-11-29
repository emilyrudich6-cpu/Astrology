import Link from "next/link";
import InvitedBanner from "@/components/InvitedBanner";
import { BRAND } from "@/lib/config";
import { ONE_TIME_OFFERS, MONTHLY, availability } from "@/lib/offers";
import NewsletterSignup from "@/components/NewsletterSignup";
import InstallBanner from "@/components/InstallBanner";
import { LAUNCH_DEEPDIVE, blackFridayLive, BLACK_FRIDAY } from "@/lib/promo";

export const revalidate = 300; // promo labels come down within 5 minutes of an offer ending

function Orbits() {
  return (
    <svg className="orbits" viewBox="0 0 160 160" aria-hidden>
      <circle cx="62" cy="80" r="46" fill="none" stroke="var(--silver)" />
      <circle cx="98" cy="80" r="46" fill="none" stroke="var(--silver)" />
    </svg>
  );
}

export default async function Home() {
  const available = await availability();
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
            <div className="hero-cta">
              <Link className="btn primary" href="/chart">Get my basic chart free</Link>
              <span className="hero-note">No account needed</span>
            </div>
            {LAUNCH_DEEPDIVE.on && available.deepdive && (
              <div className="hero-cta">
                <Link className="btn btn-white" href={`/login?next=${encodeURIComponent("/buy/deepdive")}`}>Claim my astrological Deep Dive</Link>
                {blackFridayLive() && <span className="hero-note"><mark className="marker">Free through {BLACK_FRIDAY.endsLabel}</mark></span>}
              </div>
            )}
            <div className="hero-cta">
              <Link className="btn hot-pink outlined btn-script" href="/synastry">Synastry</Link>
              {/* The same Black Friday offer the checkout honors: a new account's first Full Synastry is free */}
              <span className="hero-note">(compare two charts{blackFridayLive() && <> <mark className="marker">free through {BLACK_FRIDAY.endsLabel}</mark></>})</span>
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

      <section className="wrap block">
        <div className="card meet">
          <Orbits />
          <h2>Now meet their chart ♡</h2>
          <p>A synastry chart puts both charts side by side: attraction, communication, friction and the patterns you keep repeating.</p>
          <Link className="btn ghost small" href="/synastry?emily=1#founder">See an example</Link>
        </div>
      </section>

      <section className="wrap block plans" id="plans" aria-labelledby="plans-h">
        <h2 id="plans-h">Charts &amp; Plans</h2>
        <div className="plan-card">
          <h3>Charts</h3>
          <ul className="plan-rows">
            <li>
              <div className="plan-main">
                <p className="plan-name">First Connection</p>
                <p className="plan-blurb">Compare two charts and reveal one real connection: the aspect, its exact orb and what it means. No account needed.</p>
              </div>
              <p className="plan-price">Free</p>
              <Link className="btn small" href="/synastry#first">Reveal my first connection</Link>
            </li>
            {ONE_TIME_OFFERS.map(o => o.key === "yearahead" ? (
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
                  <p className="plan-name">{o.label}</p>
                  <p className="plan-blurb">{o.blurb}{o.key === "synastry" && <> <Link href="/synastry?example=1#example">See an example</Link></>}{o.key === "deepdive" && <> <Link href="/deep-dive">See an example</Link></>}</p>
                </div>
                <p className="plan-price">{o.priceLine}</p>
                {available[o.key]
                  ? <Link className="btn small" href={`/login?next=${encodeURIComponent(o.path)}`}>{o.cta}</Link>
                  : <span className="hint plan-soon">Coming soon</span>}
              </li>
            ))}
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
        <p className="hint" style={{ marginTop: 18 }}>Your birth chart is always free: <Link href="/chart">get my free chart</Link>. Members can change or cancel their plan from My Charts. {BRAND.name} is for entertainment and self-reflection.</p>
      </section>

      <section className="wrap block">
        <NewsletterSignup source="home" />
      </section>
    </div>
  );
}
