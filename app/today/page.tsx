import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { birthFromRow } from "@/lib/pipeline";
import { cookies, headers } from "next/headers";
import { localDay, viewerZone, personalToday, generalToday, deepDiveThemes, moreToday } from "@/lib/today";
import { monthThemes, AREA } from "@/lib/month-ahead";
import { isSubscriber } from "@/lib/friendships";
import ChartWheel from "@/components/ChartWheel";
import { ONE_TIME } from "@/lib/config";
import TodayCard from "@/components/TodayCard";

export const metadata: Metadata = { title: "Today · Vertex Point", description: "A free daily astrology check-in: today's sky, and what it touches in your own chart." };
export const dynamic = "force-dynamic";

const signOnly = (s: string) => (/unknown/i.test(s) ? null : s.split(" ").pop()!);

/** Free Today: personal for anyone with a saved chart (paid or not), a general sky note for everyone else */
export default async function Today() {
  const user = await currentUser();
  const db = supabaseAdmin();
  const { data: profile } = user ? await db.from("profiles").select("*").eq("id", user.id).maybeSingle() : { data: null };
  // The heading and every sky calculation below use this one day
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const day = localDay(viewerZone({ cookie: jar.get("vp_tz")?.value, profile: profile?.timezone, ip: h.get("x-vercel-ip-timezone") }));
  let personal: Awaited<ReturnType<typeof personalToday>> = null;
  if (user && profile?.birth_date) {
    // Deep Dive owners get a follow-up to their own reading when one of its themes fits today's transit
    const { data: dd } = await db.from("readings").select("body").eq("user_id", user.id).eq("kind", "fullchart").not("delivered_at", "is", null)
      .order("delivered_at", { ascending: false }).limit(1).maybeSingle();
    personal = await personalToday(user.id, birthFromRow(profile), day, deepDiveThemes(dd?.body)).catch(() => null);
  }
  const general = await generalToday(day);
  const { data: transits } = user ? await db.from("readings").select("id").eq("user_id", user.id).eq("kind", "yearahead")
    .not("delivered_at", "is", null).not("body", "is", null).neq("body", "").order("delivered_at", { ascending: false }).limit(1).maybeSingle() : { data: null };
  // The rest of today in the viewer's own chart, and the Month Ahead theme today's standout belongs to (members)
  const more = personal ? moreToday(personal.chart, day, personal.standout) : [];
  const member = isSubscriber(profile?.tier);
  const theme = personal && member ? monthThemes(birthFromRow(profile)).find(t => t.area === AREA[personal!.standout.natal]) : undefined;
  const name = profile?.name?.trim() || null;
  const c = personal?.chart;
  const big = c ? [c.bigThree.sun && `${signOnly(c.bigThree.sun)} Sun`, c.birth.timeKnown && `${signOnly(c.bigThree.moon)} Moon`, signOnly(c.bigThree.ascendant ?? "") && `${signOnly(c.bigThree.ascendant!)} Rising`].filter(Boolean) : [];

  return (
    <div className="today">
      <section className="today-wrap">
        <div className="today-top">
          <span className="today-brand"><span className="today-dot" aria-hidden="true">✦</span>VERTEX POINT</span>
          <span className="today-mode">{personal ? "Personal transits" : "Today's sky"}</span>
        </div>
        <h1>{personal
          ? <>What&apos;s happening today, {day.label}{name ? <>, for {name}</> : ""}?</>
          : <>What&apos;s happening in the sky today, {day.label}?</>}<span className="today-spark" aria-hidden="true">✦</span></h1>

        {personal && c && (
          <figure className="today-chart">
            <figcaption>{name ? `${name}'s birth chart` : "Your birth chart"}</figcaption>
            <ChartWheel label="Your birth chart" planets={c.planets.map(p => ({ name: p.name, lon: p.lon, retrograde: p.retrograde }))}
              cusps={c.houseCusps?.map(h => h.lon) ?? null} asc={c.angles?.[0].lon ?? null} aspects={c.aspects} />
            {big.length > 0 && <p className="today-big3">{big.join(" · ")}</p>}
          </figure>
        )}

        {personal ? <TodayCard card={personal.card} /> : <TodayCard card={general} />}
        {theme && <p className="today-theme">Part of your Month Ahead: <a href="/dashboard#month-ahead">{theme.area}</a></p>}
        {more.map(c => <TodayCard key={c.badge + c.title} card={c} />)}
        {personal && <TodayCard card={general} kicker="For everyone" />}

        <div className="today-foot">
          {!user && <>
            <p>Want it about your own chart? It&apos;s free.</p>
            <Link className="btn" href="/chart">Get my free chart</Link>
            <p className="hint"><Link href={`/login?mode=signin&next=${encodeURIComponent("/today")}`}>Sign in</Link> to see your personal update.</p>
          </>}
          {user && !profile?.birth_date && <>
            <p>Add your birth details and Today becomes about your own chart.</p>
            <Link className="btn" href={`/onboarding?next=${encodeURIComponent("/today")}`}>Add my birth details</Link>
          </>}
          {user && profile?.birth_date && !personal && <p className="hint">Nothing in your own chart stands out clearly today, so here&apos;s the sky for everyone. Check back tomorrow.</p>}
          {/* Guests see what Upcoming Transits is and keep their place through sign-in; owners open their latest forecast */}
          {transits
            ? <p className="hint">Looking further ahead? <Link href={`/reading/${transits.id}`}>Open your Upcoming Transits (next 12 months)</Link>.</p>
            : <p className="hint">Looking further ahead? <Link href={user ? "/dashboard#transits" : `/login?next=${encodeURIComponent("/buy/yearahead")}`}>Upcoming Transits (next 12 months)</Link> maps your personal dates for the year ahead, {ONE_TIME.yearahead.price} one time.</p>}
          <p className="hint"><em>For entertainment and self-reflection.</em></p>
        </div>
      </section>
    </div>
  );
}
