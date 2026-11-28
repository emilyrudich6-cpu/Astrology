import Link from "next/link";
import type { Metadata } from "next";
import ChartWheel from "@/components/ChartWheel";
import { natalChart } from "@/lib/engine/natal";
import { synastry } from "@/lib/engine/transits";
import { ONE_TIME, TIERS } from "@/lib/config";
import InviteCard from "@/components/InviteCard";
import { FEATURES } from "@/lib/features";
import { currentUser } from "@/lib/supabase";
import { getInviteCode, inviteLink, inviteStatus } from "@/lib/referrals";
import { blackFridayLive, BLACK_FRIDAY } from "@/lib/promo";
import { emilyReady } from "@/lib/emily";
import FounderCompare from "@/components/FounderCompare";
import FirstConnection from "@/components/FirstConnection";

export const metadata: Metadata = {
  title: "Synastry Reading · Vertex Point",
  description: "Your chart next to theirs: attraction, communication, friction, the patterns you repeat, and when your timelines line up.",
};

// A fictional pair, clearly labeled. Their charts are calculated live; the written example below was based on these calculations.
import { MARA, THEO, exampleDoc } from "@/lib/example-synastry";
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
  const offer = ONE_TIME.synastry;
  const free = blackFridayLive();
  const ctaLabel = free ? `${offer.cta} · Free for Black Friday` : `${offer.cta} · ${offer.price}`;
  const signedIn = !!(await currentUser());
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
        <p className="duo-kicker">Synastry Reading</p>
        <h1>Now meet their <span className="nowrap">chart <span className="emoji" role="img" aria-label="heart on fire">❤️‍🔥</span></span></h1>
        <p className="support">Your chart next to theirs, calculated to the minute: what pulls you together, how you talk, where you rub, and the dates your timelines line up.</p>
        <ul className="duo-labels" aria-label="Works for any kind of connection">
          <li>Family</li><li>Friends</li><li>Attraction</li><li>Romance</li>
        </ul>
        <div className="duo-cta bubble">
          {/* Public sample: display names and this excerpt only */}
          <figure className="sample-card" id="first">
            <figcaption>Sample reading</figcaption>
            <p className="sample-names">Emily &amp; S.</p>
            <p className="sample-title">Same direction, familiar rhythm</p>
            <blockquote>&ldquo;Your North Nodes are only 0°03′ apart. In this reading, that suggests a shared sense of where you&apos;re headed, along with some familiar habits you might fall back into together.&rdquo;</blockquote>
          </figure>
          <FirstConnection signedIn={signedIn} fullCta={ctaLabel} />
          <p className="hint">Free: one real connection between two charts, with the aspect and exact orb. No account needed to see it.</p>
          <p style={{ marginTop: 14 }}><Link className="btn hot-pink" href={`/login?next=${encodeURIComponent("/buy/synastry")}`}>{ctaLabel}</Link></p>
          {free && <p className="hint"><strong>Black Friday:</strong> your first Full Synastry is free (usually {offer.price}). One per account, through {BLACK_FRIDAY.endsLabel}. No card needed.</p>}
          <p className="hint">Full Synastry is {offer.price}, one time per pair, and saved so you can reopen it any time. Or join <Link href="/#plans">{TIERS.deep.label}, {TIERS.deep.price.replace(" / ", "/")}</Link> for short Synastry and Destiny Connections with every friend who opts in.</p>
        </div>
        <div className="duo-wheels compact" aria-label="Two charts overlapping">
          <div className="w1">{wheel(a, "Mara's chart (fictional)")}</div>
          <div className="w2">{wheel(b, "Theo's chart (fictional)")}</div>
        </div>
      </section>

      {emilyReady() && (
        <section className="narrow" id="founder">
          <div className="bubble founder-card">
            <h2>Don&apos;t know their birthday?</h2>
            <p className="support">That&apos;s okay. You can compare with mine. My chart is already here. Enter your own birth details and see if we get along.</p>
            <p className="founder-free">Free, no account needed</p>
            <FounderCompare fullCta={free ? "Compare with someone in your life · Free" : `Compare with someone in your life · ${offer.price}`} />
            <p className="founder-sign">Emily, founder of Vertex Point</p>
          </div>
        </section>
      )}

      <section className="narrow duo-example" id="example">
        <details className="example-fold" open={openExample === "1"}>
          <summary><span className="btn hot-pink">See a full example reading</span></summary>
          <p className="duo-label">Example reading. Mara and Theo are fictional, and so are their birth details.</p>
          <figure className="duo-insight">
            <figcaption>From Mara &amp; Theo&apos;s reading <span>(fictional)</span>{quote && <> · {quote.aspect}</>}</figcaption>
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
            <div className="example-report"><SynastryView doc={doc} /></div>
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
          <div className="duo-cta" style={{ marginTop: 30 }}>
            <Link className="btn hot-pink" href={`/login?next=${encodeURIComponent("/buy/synastry")}`}>{ctaLabel}</Link>
          </div>
        </details>
      </section>
      <div className="narrow" style={{ paddingBottom: 40 }}><Invite /></div>
    </div>
  );
}
