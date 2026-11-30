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
  const [available, deep, syn] = await Promise.all([availability(), viewerPrice("deepdive", user?.id), viewerPrice("synastry", user?.id)]);
  const note = (t: string | null) => t && <span className="hero-note"><mark className="marker">{t}</mark></span>;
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
            {/* The free chart is always the first step; Deep Dive and Synastry follow as separate next steps */}
            <div className="hero-cta">
              <Link className="btn primary hot-pink" href="/chart">Get my free chart</Link>
              <span className="hero-note">No account needed</span>
            </div>
            {available.deepdive && (
              <div className="hero-cta">
                <Link className="btn hot-pink outlined btn-script hero-offer" href={`/login?next=${encodeURIComponent("/buy/deepdive")}`}>{deep.free || (!user && deep.note) ? "Claim" : "Get"} my astrological Deep Dive</Link>
                {note(deep.note)}
              </div>
            )}
            <div className="hero-cta">
              <Link className="btn hot-pink outlined btn-script hero-offer" href="/synastry">Synastry</Link>
              <p className="hero-cta-description">Overlay your chart with someone else&apos;s to see how you connect.</p>
              {note(syn.note)}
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
