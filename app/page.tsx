import Link from "next/link";
import InvitedBanner from "@/components/InvitedBanner";
import { availability } from "@/lib/offers";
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
                <Link className="btn primary hot-pink" href="/chart">Get my basic chart free</Link>
                <span className="hero-note">No account needed</span>
              </div>
            )}
            {available.deepdive && (
              <div className="hero-cta">
                <Link className="btn hot-pink outlined btn-script hero-offer" href={`/login?next=${encodeURIComponent("/buy/deepdive")}`}>{freeDeepDiveLive() ? "Claim" : "Get"} my astrological Deep Dive</Link>
                {freeDeepDiveLive() && freeNote}
              </div>
            )}
            <div className="hero-cta">
              <Link className="btn hot-pink outlined btn-script hero-offer" href="/synastry">Synastry</Link>
              <p className="hero-cta-description">Overlay your chart with someone else&apos;s to see how you connect.</p>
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
        </div>
      </section>

      <section className="wrap block" aria-labelledby="learn-heading">
        <h2 id="learn-heading">Learn Astrology</h2>
        <p className="hint">Explore the zodiac and learn what each sign means as a Sun, Moon, or Rising sign. Free to browse.</p>
        <Link className="link-arrow" href="/signs">Explore all 12 zodiac signs →</Link>
      </section>

      <section className="wrap block">
        <NewsletterSignup source="home" />
      </section>
    </div>
  );
}
