import Link from "next/link";
import type { Metadata } from "next";
import ChartWheel from "@/components/ChartWheel";
import { natalChart } from "@/lib/engine/natal";
import { synastry } from "@/lib/engine/transits";
import { TIERS } from "@/lib/config";
import InviteCard from "@/components/InviteCard";
import { FEATURES } from "@/lib/features";
import { currentUser } from "@/lib/supabase";
import { getInviteCode, inviteLink, inviteStatus } from "@/lib/referrals";
import { viewerPrice } from "@/lib/offers";
import { freeSynastryReadingId } from "@/lib/promo";
import { emilyReady } from "@/lib/emily";
import FounderCompare from "@/components/FounderCompare";
import FirstConnection from "@/components/FirstConnection";

export const metadata: Metadata = {
  title: "Synastry · Vertex Point",
  description: "Your chart next to theirs: attraction, communication, friction, the patterns you repeat, and when your timelines line up.",
};

// A fictional pair, clearly labeled. Their charts are calculated live; the written example below was based on these calculations.
import { MARA, THEO, exampleDoc } from "@/lib/example-synastry";
import { overlayFromBirths } from "@/lib/shared-stars-server";
import SynastryView from "@/components/reading/SynastryView";
import { after } from "next/server";

const SECTIONS: { id: string; title: string; body: string[] }[] = [
  { id: "attraction", title: "Attraction", body: [
    "Mara's Aries Sun lands in Theo's 7th house, the house of partnership. To Theo, she can feel less like a date and more like the person he's been waiting for. Her Sun also makes an easy trine to his Venus in Leo, less than a degree from exact: he admires her nerve, and she lights up around his warmth.",
    "Her Midheaven sits on his Venus too. Theo is drawn to what Mara is building in the world, and he's likely to be her loudest fan." ] },
  { id: "communication", title: "Communication", body: [
    "Mara's Jupiter sits almost exactly on Theo's Mercury and close to his Sun, all in Libra. Talking with her makes his ideas feel bigger and more possible. Conversations run long and generous.",
    "Theo's Sun, Mercury and Mars all fall in Mara's 11th house of friendship. Whatever else this is, it starts as two people who genuinely like each other." ] },
  { id: "friction", title: "Friction", body: [
    "Mara's Sun squares Theo's Cancer Moon within half a degree. Her directness is honest, but it can land on his softest spot. He may need more reassurance than she naturally thinks to give.",
    "Her Saturn opposes his Venus, so she can come across as the realist who questions his plans for pleasure and spending. Said with care, it steadies him. Said in a hurry, it stings." ] },
  { id: "pattern", title: "The pattern you repeat", body: [
    "Mara's Neptune squares Theo's Mars and opposes his Midheaven, both within a degree. She can idealize where he's headed, then feel confused when his drive goes somewhere she didn't picture. The fix is simple and hard: ask, don't assume.",
    "Theo's Pluto sits in Mara's 1st house, near her Ascendant. Being with him changes how she sees herself. It's intense, and it's part of why this one doesn't feel casual." ] },
  { id: "timelines", title: "When your timelines line up", body: [
    "From mid-November 2026 to mid-January 2027, Jupiter crosses Mara's Midheaven while it crosses Theo's Venus: a good window to make something public, like a move, a launch or an announcement together.",
    "At the same time, Saturn opposes Mara's Jupiter and Theo's Sun, so expect a reality check about what you can both carry. Late June to July 2027, Uranus trines her Jupiter and his Sun, bringing a lighter, more spontaneous stretch." ] },
];

export const dynamic = "force-dynamic";

async function Invite() {
  if (!FEATURES.referrals) return null;
  const user = await currentUser();
  if (!user) return <InviteCard link={null} state={{ kind: "none" }} signedIn={false} />;
  const code = await getInviteCode(user.id);
  if (!code) return null; // no profile yet
  return <InviteCard link={inviteLink(code)} state={await inviteStatus(user.id)} />;
}

export default async function TwoOfYou({ searchParams }: { searchParams: Promise<{ example?: string }> }) {
  const { example: openExample } = await searchParams;
  const a = natalChart(MARA), b = natalChart(THEO);
  const top = synastry(a, b).aspects.filter((x: any) => x.major).sort((x: any, y: any) => x.orb - y.orb).slice(0, 6);
  const wheel = (c: typeof a, label: string) => (
    <ChartWheel label={label} asc={c.angles?.[0].lon ?? null} cusps={c.houseCusps?.map(h => h.lon) ?? null}
      planets={c.planets.map(p => ({ name: p.name, lon: p.lon, retrograde: p.retrograde }))} aspects={[]} />
  );
  const user = await currentUser();
  const signedIn = !!user;
  // The same rule checkout uses: Free only for a signed-in account that can still claim it; signed out, an account-required note
  const v = await viewerPrice("synastry", user?.id);
  // A signed-in account that has used its free comparison reopens that saved comparison; no single-comparison price is shown
  const savedId = signedIn && v.used ? await freeSynastryReadingId(user?.id) : null;
  const savedHref = savedId ? `/reading/${savedId}` : "/dashboard";
  const ctaLabel = v.used ? "Open my chart comparison" : `GET THE FULL TEA · ${v.priceLine}`;
  const offerNote = v.free ? `${v.note}. No card needed.`
    : v.note ? `${v.note}.`
    : v.used ? "Your first chart comparison is saved. Vertex Point Monthly includes chart comparisons with every friend who shares theirs."
    : "Vertex Point Monthly includes chart comparisons with every friend who shares theirs.";
  // The full example is the real report, written once and saved; until then the short example shows
  const doc = await exampleDoc();
  // Quote and teaser come from the saved report itself, so they always match it
  const topId = doc?.text.top5?.[0]?.id;
  const topRow = topId ? doc!.calc.aspects.find(x => x.id === topId) : undefined;
  const quote = topRow ? { aspect: topRow.aspect, line: doc!.text.aspects.find(x => x.id === topId)?.text ?? doc!.text.top5[0].line } : null;
  const dateId = doc?.text.keyDates?.[0]?.id;
  const keyDate = dateId ? doc!.calc.keyDates.find(k => k.id === dateId) : undefined;
  const teaser = keyDate ? { date: keyDate.date, text: doc!.text.keyDates[0].forBoth } : null;
  if (!doc && process.env.CRON_SECRET && process.env.NEXT_PUBLIC_SITE_URL) {
    const site = process.env.NEXT_PUBLIC_SITE_URL, secret = process.env.CRON_SECRET;
    after(() => fetch(`${site}/api/example/synastry`, { method: "POST", headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(5000) }).catch(() => {}));
  }
  return (
    <div className="duo">
      <section className="narrow duo-hero">
        <h1>Synastry</h1>
        <p className="support">Overlay your birth chart with someone else&apos;s to see how your astrological placements interact. Try it with a friend, a crush, or a partner.</p>
        <div className="duo-cta bubble" id="first">
          {/* Birth details first; then the five-choice connection sheet opens */}
          <p className="hint"><strong>Where do you two click?</strong> Free preview: one real connection between your two charts, with what it means. No account needed for the preview.</p>
          {/* One upgrade button and one offer line, drawn by the form itself so it never repeats under a result */}
          <FirstConnection signedIn={signedIn} fullCta={ctaLabel} fullHref={v.used ? savedHref : `/login?next=${encodeURIComponent("/buy/synastry")}`} offerNote={offerNote} />
          <p className="member-link"><Link href="/plans">Or join {TIERS.deep.label}: chart comparisons and Fate Markers with every friend who shares theirs.</Link></p>
          <p className="member-small">{TIERS.deep.price.replace(" / ", "/")} · Short Synastry and Destiny Connections with friends who opt in. Cancel any time.</p>
        </div>
        {/* Right under the main form: "See an example" → Compare your chart with Emily (always Platonic) */}
        {emilyReady() && (
          <div className="founder-under" id="founder">
            <FounderCompare fullCta={v.used ? "Open my chart comparison" : "Compare with someone in your life · Free"} fullHref={v.used ? savedHref : `/login?next=${encodeURIComponent("/buy/synastry")}`} />
          </div>
        )}
        <div className="duo-wheels compact" aria-label="Two charts overlapping">
          <div className="w1">{wheel(a, "Mara's chart (fictional)")}</div>
          <div className="w2">{wheel(b, "Theo's chart (fictional)")}</div>
        </div>
      </section>

      {openExample === "1" && <section className="narrow duo-example" id="example">
        <details className="example-fold" open>
          <summary><h2 className="example-h">Full example chart</h2></summary>
          <p className="duo-label">Example chart. Mara and Theo are fictional, and so are their birth details.</p>
          <figure className="duo-insight">
            <figcaption>From Mara &amp; Theo&apos;s chart <span>(fictional)</span>{quote && <> · {quote.aspect}</>}</figcaption>
            <blockquote>{quote ? quote.line : "Her Aries Sun trines his Venus in Leo, less than a degree from exact: he admires her nerve, and she lights up around his warmth."}</blockquote>
          </figure>
          <nav className="duo-jump" aria-label="Jump to a part of the example">
            {doc ? <><a href="#syn-vibe">The vibe</a><a href="#syn-houses">Whose houses</a><a href="#syn-aspects">The aspects</a><a href="#syn-dates">Key dates</a></>
              : <><a href="#attraction">Attraction</a><a href="#friction">Friction</a><a href="#timelines">When your timelines line up</a></>}
          </nav>
          {teaser
            ? <p className="duo-offer">Their next key date: <strong>{teaser.date}</strong>. {teaser.text} Yours shows the dates for the two of you.</p>
            : <p className="duo-offer">Their timelines line up <strong>mid-November 2026 to mid-January 2027</strong> and again in <strong>late June to July 2027</strong>. Yours shows the dates for the two of you.</p>}
          {doc ? (
            <div className="example-report"><SynastryView doc={doc} stars={overlayFromBirths(MARA, THEO, doc.calc.header.relationship, false)} /></div>
          ) : (
            <>
              <h2>Mara &amp; Theo</h2>
              <p className="hint">Mara: {a.bigThree.sun.replace(/^\S+\s/, "")} Sun, {a.bigThree.moon.replace(/^\S+\s/, "")} Moon, {a.bigThree.ascendant.replace(/^\S+\s/, "")} Rising. Theo: {b.bigThree.sun.replace(/^\S+\s/, "")} Sun, {b.bigThree.moon.replace(/^\S+\s/, "")} Moon, {b.bigThree.ascendant.replace(/^\S+\s/, "")} Rising.</p>
              {SECTIONS.map(s => (
                <article key={s.title} id={s.id} className="duo-sec">
                  <h3>{s.title}</h3>
                  {s.body.map((p, i) => <p key={i}>{p}</p>)}
                </article>
              ))}
              <details className="full">
                <summary>See their closest connections</summary>
                <table className="data">
                  <thead><tr><th>Mara</th><th>Aspect</th><th>Theo</th><th>Orb</th></tr></thead>
                  <tbody>{top.map((x: any, i: number) => <tr key={i}><td>{x.Mara}</td><td>{x.aspect}</td><td>{x.Theo}</td><td>{x.orb}°</td></tr>)}</tbody>
                </table>
              </details>
            </>
          )}
        </details>
      </section>}
      <div className="narrow" style={{ paddingBottom: 10 }}><Invite /></div>

    </div>
  );
}
