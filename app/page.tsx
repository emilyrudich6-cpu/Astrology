import Link from "next/link";
import InvitedBanner from "@/components/InvitedBanner";
import { availability, viewerPrice } from "@/lib/offers";
import { currentUser } from "@/lib/supabase";
import NewsletterSignup from "@/components/NewsletterSignup";
import InstallBanner from "@/components/InstallBanner";

// Promo lines depend on the viewer (signed out: account required; signed in: only what this account can still claim)
export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser().catch(() => null);
  const [available, deep] = await Promise.all([availability(), viewerPrice("deepdive", user?.id)]);
  // One bold lilac eligibility line on plain plum (no highlight painted behind it)
  const note = (t: string | null) => t && <p className="vp-eligibility">{t}</p>;
  // Destinations by sign-in and allowance: a used allowance goes to the saved chart, so nothing is claimed twice
  const fullChartHref = !user ? `/login?next=${encodeURIComponent("/buy/deepdive")}` : deep.used ? "/dashboard" : "/buy/deepdive";
  // Chart comparisons are free for everyone, so this always opens the comparison form
  const comparisonHref = "/synastry";
  return (
    <div className="home-stars">
      <InstallBanner />
      <InvitedBanner />
      <section className="wrap hero">
        <div className="hero-copy">
          <h1>You know your Sun sign.</h1>
          <p className="sub">Get to know what the rest of the sky says about you.</p>
          <div className="hero-actions">
            {available.deepdive && (
              <div className="hero-cta">
                <Link className="btn primary hot-pink vp-button-label hero-offer" href={fullChartHref}>Explore My Full Natal Chart</Link>
                <p className="vp-action-detail">What did the sky say about me the moment I was born?</p>
                <p className="vp-action-detail">Includes your numerology.</p>
                {note(deep.note)}
              </div>
            )}
            <div className="hero-cta">
              <Link className="btn hot-pink outlined btn-script hero-offer" href={comparisonHref}>Compare Two Charts</Link>
              <p className="vp-action-detail">Explore your connection with a date, a crush, a friend, a business partner, or a family member.</p>
            </div>
            <p className="vp-eligibility">One full natal chart free per account. Chart comparisons are free, as many as you like.</p>
            <div className="hero-cta">
              <p className="vp-membership-headline">Add your friends. Check your chemistry.</p>
              <Link className="link-arrow vp-button-label" href="/plans">Vertex Point Monthly →</Link>
              <p className="vp-action-detail">Discover the Fate Markers you share. Choose what to pin.</p>
              <p className="hero-cta-description">Compare charts with friends who share theirs, without entering their birth details again.</p>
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
