import { viewerPrice } from "@/lib/offers";
import { natalContextAllowed } from "@/lib/natal-context-server";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { birthFromRow } from "@/lib/pipeline";
import { areFriends, compareAccess, CLOSED_REASON, canSeeTodayOf, listFriends, isSubscriber } from "@/lib/friendships";
import { TIERS, ONE_TIME } from "@/lib/config";
import { natalChart } from "@/lib/engine/natal";
import { localDay, personalToday, pairTodayLine } from "@/lib/today";
import { getAlong, destinyConnections } from "@/lib/destiny";
import { revealBetween } from "@/lib/first-connection";
import { typeLabel } from "@/lib/relationship";
import AutoRefresh from "@/components/AutoRefresh";
import TodayCard from "@/components/TodayCard";
import DestinyTabs from "@/components/DestinyTabs";
import { FriendFullSynastry, PermissionToggle, RemoveFriend } from "@/components/friends/FriendControls";

export const metadata: Metadata = { title: "Friend · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

const REL: Record<string, string> = { friend: "as friends", partner: "as partners", family: "as family" };

/** One friend. Nothing about their chart shows until they opt in; access is re-checked on every visit and old link. */
export default async function FriendPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ reading?: string }> }) {
  const { id } = await params;
  const { reading: started } = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/friends/${id}`)}`);
  if (!(await areFriends(user.id, id))) return (
    <section className="narrow friends-page" style={{ padding: "40px 22px 90px", maxWidth: 560 }}>
      <h1>You&apos;re not friends with this person</h1>
      <p><Link href="/friends">Back to Friends</Link></p>
    </section>
  );
  const db = supabaseAdmin();
  const f = (await listFriends(user.id)).find(x => x.id === id)!;
  const access = await compareAccess(user.id, id); // friendship + their permission + both charts
  const member = access.ok && isSubscriber(access.viewer.tier);
  const me = access.ok ? { name: "You", birth: birthFromRow(access.viewer) } : null;
  const them = access.ok ? { name: f.name, birth: birthFromRow(access.friend) } : null;
  const along = member && me && them ? getAlong(me, them) : null;
  const destiny = member && me && them ? destinyConnections(me, them) : null;
  // First Connection · Free: without a membership, a peek at one real connection (only once the friend has opted in)
  const peek = !member && me && them ? revealBetween(me, them, "platonic") : null;
  const { data: readings } = access.ok
    ? await db.from("readings").select("id,relationship,status,delivered_at").eq("user_id", user.id).eq("friend_id", id).neq("status", "failed").order("created_at", { ascending: false })
    : { data: [] as any[] };
  const writing = (readings ?? []).some(r => !r.delivered_at);

  // Friend Weather: only while they share their day with you, and only for members
  let weather: Awaited<ReturnType<typeof personalToday>> = null, why: string | null = null;
  if (member && access.ok && (await canSeeTodayOf(user.id, id))) {
    weather = await personalToday(id, birthFromRow(access.friend), localDay(access.friend.timezone)).catch(() => null);
    // "Why today?" only when a verified current transit touches both charts
    why = pairTodayLine(natalChart(birthFromRow(access.viewer)), natalChart(birthFromRow(access.friend)), localDay(access.viewer.timezone), f.name);
  }
  const synView = await viewerPrice("synastry", user.id);
  const iAllowNatal = await natalContextAllowed(user.id, id); // what I let this friend's Synastry with me use // Free only while this account can still claim it, same rule as /api/buy
  const fullLabel = synView.label;

  return (
    <section className="narrow friends-page" style={{ padding: "32px 22px 90px", maxWidth: 620 }}>
      <p className="no-print"><Link href="/friends">← Friends</Link></p>
      <p className="friends-kicker">✦ Friend</p>
      <h1>You + {f.name}</h1>

      {!access.ok ? (
        <p className="notice">{access.reason === "no_permission" ? `${f.name} hasn't opted in to chart comparison with you yet. Their comparisons and Friend Weather appear here once they do.` : CLOSED_REASON[access.reason]}</p>
      ) : (
        <>
          {weather && (
            <div className="friend-weather">
              <h2 className="sub-h">Friend Weather</h2>
              <TodayCard card={{ ...weather.card, title: weather.card.title.replace(/\byour\b/, "their"), fromReading: undefined }} kicker={`${f.name}'s day`} />
              {why && <details className="why-today"><summary>Why today?</summary><p>{why}</p><p className="hint"><a href="#get-along">See how your charts connect</a></p></details>}
            </div>
          )}

          {!member && (
            <div id="first-connection" className="fc-peek">
              <p className="friends-kicker">✦ First Connection · Free</p>
              {peek ? (
                <>
                  <p className="type-label">{typeLabel(peek.relationship)} · You + {f.name}</p>
                  <h3>Your {peek.yourPoint} {peek.aspect} {f.name}&apos;s {peek.theirPoint}</h3>
                  <p className="fc-orb">Orb {peek.orbText}{peek.approximate ? " · a birth time is missing, so this was checked across the whole day" : ""}</p>
                  <p>{peek.line}</p>
                </>
              ) : <p className="hint">No single contact stands out clearly between your charts yet. Adding birth times can bring one into focus.</p>}
            </div>
          )}

          <div id="get-along">
            <h2 className="sub-h">Do we get along?</h2>
            {along ? (
              <div className="along">
                {along.standout && <div className="along-block"><h3>What stands out</h3><p><strong>{along.standout.title}</strong> <span className="hint">orb {along.standout.orbText}</span></p><p>{along.standout.line}</p></div>}
                <div className="along-block"><h3>Where you click</h3>{along.click.length ? along.click.map(c => <p key={c.you + c.them}><strong>Your {c.you} {c.aspect} their {c.them}</strong> <span className="hint">orb {c.orbText}</span><br />{c.line}</p>) : <p className="hint">No close easy contacts. You click in quieter ways.</p>}</div>
                <div className="along-block"><h3>Where you clash</h3>{along.clash.length ? along.clash.map(c => <p key={c.you + c.them}><strong>Your {c.you} {c.aspect} their {c.them}</strong> <span className="hint">orb {c.orbText}</span><br />{c.line}</p>) : <p className="hint">No close friction contacts. Lucky you two.</p>}</div>
                {along.approximate && <p className="hint">One birth time is missing, so only contacts that hold all day are shown.</p>}
              </div>
            ) : (
              <p className="hint">Short Synastry, Destiny Connections and Friend Weather are part of <Link href="/dashboard?plan=deep">{TIERS.deep.label}, {TIERS.deep.price.replace(" / ", "/")}</Link>. {f.name} only needs a free account.</p>
            )}
          </div>

          <div className="full-upgrade">
            <h2 className="sub-h">Chart comparison</h2>
            {(readings ?? []).length > 0 ? (
              <ul className="friend-readings">{readings!.map(r => (
                <li key={r.id}>{r.delivered_at ? <Link href={`/reading/${r.id}`}>Open your chart comparison {REL[r.relationship ?? ""] ?? ""} →</Link>
                  : <span>Your chart comparison is being written{r.id === started ? " now" : ""}…</span>}</li>
              ))}</ul>
            ) : member ? (
              <>
                <p className="hint">Compare your chart with {f.name}&apos;s, using the birth details they&apos;ve already shared. Their details stay private. Running a comparison doesn&apos;t notify them.</p>
                <FriendFullSynastry friendId={id} label="Compare our charts" />
              </>
            ) : (
              <p className="hint">Comparing charts with friends who share theirs is part of <Link href="/plans">{TIERS.deep.label}</Link>. Adding {f.name} as a friend stays free.</p>
            )}
            {writing && <AutoRefresh seconds={8} />}
          </div>

          {destiny && <DestinyTabs name={f.name} mine={destiny.mine} theirs={destiny.theirs} vertexNeedsTime={destiny.vertexNeedsTime} />}
        </>
      )}

      <h2 className="sub-h">What {f.name} can see</h2>
      <PermissionToggle friendId={id} field="compare_allowed" initial={f.iAllowCompare} label={`Let ${f.name} compare charts with me`} hint="(turn it off any time; comparisons with you close right away)" />
      <PermissionToggle friendId={id} field="share_today" initial={f.iShareToday} label={`Share my day with ${f.name} (Friend Weather)`} />
      <PermissionToggle friendId={id} field="natal_context_allowed" initial={iAllowNatal} label={`Let ${f.name}'s chart comparison with me use my natal chart context`}
        hint="(my chart ruler, planets on my angles and my closest natal patterns, to explain which of our connections matter most; never my birth details or my Deep Dive text. Off any time.)" />
      <p style={{ marginTop: 24 }}><RemoveFriend friendId={id} name={f.name} /></p>
      <p className="hint"><em>For entertainment and self-reflection.</em></p>
    </section>
  );
}
