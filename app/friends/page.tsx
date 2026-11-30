import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { birthFromRow } from "@/lib/pipeline";
import { listFriends, getInviteCode, friendInviteLink, isSubscriber, pairTodayAllowed } from "@/lib/friendships";
import { northNodeCards } from "@/lib/north-node";
import { FEATURES } from "@/lib/features";
import { TIERS, Tier, ONE_TIME } from "@/lib/config";
import { bigThree, SAVED_FRIENDS_MAX } from "@/lib/friends";
import { currentOffer } from "@/lib/stripe";
import { viewerPrice } from "@/lib/offers";
import { planUsedThisMonth, allowanceStart } from "@/lib/quota";
import { natalChart } from "@/lib/engine/natal";
import { memberPerks } from "@/lib/plans";
import { localDay, pairTodayLine } from "@/lib/today";
import SavedFriends from "@/components/SavedFriends";
import { PermissionToggle } from "@/components/friends/FriendControls";
import InviteFriends from "@/components/friends/InviteFriends";

export const metadata: Metadata = { title: "Friends · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Friends: invite link, accepted friends and what each may do with your chart, North Node Connections, saved charts */
export default async function Friends() {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/friends")}`);
  const db = supabaseAdmin();
  const { data: profile } = await db.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile?.birth_date) redirect(`/onboarding?next=${encodeURIComponent("/friends")}`);
  const member = isSubscriber(profile.tier);
  const synView = await viewerPrice("synastry", user.id); // the same Free-or-price rule checkout uses
  const [code, friends] = await Promise.all([getInviteCode(user.id), listFriends(user.id)]);

  // North Node Connections: friends who allow comparison, ranked by contacts to MY North Node
  const comparable = friends.filter(f => f.theyAllowCompare && f.hasChart);
  let nodeCards: ReturnType<typeof northNodeCards> = [];
  if (member && comparable.length) {
    const { data: rows } = await db.from("profiles").select("*").in("id", comparable.map(f => f.id));
    nodeCards = northNodeCards(birthFromRow(profile), (rows ?? []).filter(r => r.birth_date).map(r => ({ id: r.id, name: comparable.find(f => f.id === r.id)!.name, birth: birthFromRow(r) })));
  }

  // Later release: "You two today" for friends who both share Today and both allow comparison
  const pairNotes: { id: string; name: string; line: string }[] = [];
  if (FEATURES.friendToday) {
    const day = localDay(profile.timezone);
    const mine = natalChart(birthFromRow(profile));
    for (const f of friends.filter(f => f.iShareToday && f.theyShareToday && f.iAllowCompare && f.theyAllowCompare)) {
      if (!(await pairTodayAllowed(user.id, f.id))) continue;
      const { data: fp } = await db.from("profiles").select("*").eq("id", f.id).maybeSingle();
      if (!fp?.birth_date) continue;
      const line = pairTodayLine(mine, natalChart(birthFromRow(fp)), day, f.name);
      if (line) pairNotes.push({ id: f.id, name: f.name, line });
    }
  }

  // Saved charts (birth details typed in by the member) stay here too, so Friends is one place
  const tier = TIERS[profile.tier as Tier];
  const { data: people } = await db.from("people").select("id,name,relationship,birth_date,birth_time,birth_place,latitude,longitude,timezone")
    .eq("user_id", user.id).eq("purchased", false).order("created_at");
  const saved = (people ?? []).map(f => ({ ...f, birth_place: f.birth_place ?? "", big3: bigThree(birthFromRow(f)) }));
  const compat = await currentOffer("synastry").catch(() => null);
  const perks = await memberPerks(profile);
  const used = perks.compatPerMonth ? await planUsedThisMonth(user.id, profile.timezone, "synastry", profile.stripe_subscription_id) : 0;
  // The allowance renews on the member's billing day
  const renews = perks.compatPerMonth ? await (async () => { const d = new Date(await allowanceStart(profile.stripe_subscription_id, profile.timezone)); d.setUTCMonth(d.getUTCMonth() + 1); return d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: profile.timezone }); })() : undefined;

  return (
    <div className="friends-page">
      <section className="narrow" style={{ padding: "32px 22px 20px", maxWidth: 620 }}>
        <p className="friends-kicker">✦ Friends</p>
        <h1>Your friends on Vertex Point</h1>
        <p className="hint">Invite friends with your link. Each of you adds your own birth details once, and each of you decides, friend by friend, whether the other can compare charts with you.</p>
        {code && <InviteFriends link={friendInviteLink(code)} />}
      </section>

      {/* First Connection lives here now: a free peek at one real connection with each friend who opts in */}
      {!member && (
        <section className="narrow" style={{ maxWidth: 620 }} aria-labelledby="fc-h">
          <div className="fc-peek">
            <p className="friends-kicker">✦ First Connection · Free</p>
            <h2 id="fc-h" className="sub-h" style={{ marginTop: 4 }}>One real connection with a friend</h2>
            <p className="hint">When a friend lets you compare charts, see one real connection between you: the aspect, its exact orb and what it means. Free, no membership needed. Their birth details stay private.</p>
          </div>
        </section>
      )}

      {member && (
        <section className="narrow nn-section" style={{ maxWidth: 620 }} aria-labelledby="nn-h">
          <p className="friends-kicker">✦ North Node Connections</p>
          <h2 id="nn-h">Who brings you closer to your destiny?</h2>
          {nodeCards.length === 0 ? (
            <p className="nn-empty">No connections to show yet. When friends allow chart comparison, the ones whose planets touch your North Node appear here, strongest first.</p>
          ) : (
            <ol className="nn-list">
              {nodeCards.map((c, i) => (
                <li key={c.friendId}>
                  <Link className="nn-card" href={`/friends/${c.friendId}`}>
                    <span className="nn-rank" aria-hidden="true">{i + 1}</span>
                    <span className="nn-body">
                      <span className="nn-title"><strong>{c.name}:</strong> {c.title.replace(/^The /, "the ")}</span>
                      <span className="nn-line">{c.sentence}</span>
                    </span>
                    <span className="nn-go" aria-hidden="true">✦</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <p className="hint"><em>For entertainment and self-reflection.</em></p>
        </section>
      )}

      {pairNotes.length > 0 && (
        <section className="narrow" style={{ maxWidth: 620 }}>
          <h2 className="sub-h">You two today</h2>
          {pairNotes.map(p => <div key={p.id} className="friend-card"><h4>You + {p.name}</h4><p>{p.line}</p></div>)}
        </section>
      )}

      <section className="narrow" style={{ maxWidth: 620, paddingBottom: 30 }}>
        <h2 className="sub-h">Friends</h2>
        {friends.length === 0 && <p className="friends-empty">No friends yet. Share your invite link and they&apos;ll appear here once they accept.</p>}
        {friends.map(f => (
          <div key={f.id} className="friend-card friend-acct">
            <div className="friend-head"><h4><Link href={`/friends/${f.id}`}>{f.name}</Link></h4></div>
            <PermissionToggle friendId={f.id} field="compare_allowed" initial={f.iAllowCompare} label={`Let ${f.name} compare charts with me`} hint="(they never see your birth details)" />
            <PermissionToggle friendId={f.id} field="share_today" initial={f.iShareToday} label={`Share my day with ${f.name} (Friend Weather)`} />
            {!f.theyAllowCompare ? <p className="hint">{f.name} hasn&apos;t opted in to chart comparison with you yet.</p> : !member ? (
              <p className="friend-ctas">
                <Link className="btn small hot-pink" href={`/friends/${f.id}#first-connection`}>See our first connection · Free</Link>
              </p>
            ) : (
              <p className="friend-ctas">
                <Link className="btn small" href={`/friends/${f.id}#get-along`}>Do we get along?</Link>
                <Link className="linklike" href={`/friends/${f.id}`}>{f.theyShareToday && member ? "Friend Weather & " : ""}Destiny Connections →</Link>
              </p>
            )}
          </div>
        ))}
        {!member && <p className="hint">With {TIERS.deep.label} ({TIERS.deep.price.replace(" / ", "/")}): short Synastry, Destiny Connections and Friend Weather with every friend who opts in. Friends only need a free account. Cancel any time. {ONE_TIME.synastry.label} is a separate one-time purchase: {synView.free ? <>free for your account right now ({synView.note})</> : <>{ONE_TIME.synastry.price} per pair</>}.</p>}
      </section>

      <section className="narrow" id="saved" aria-labelledby="saved-heading" style={{ maxWidth: 620 }}>
        <div className="panel saved-charts">
          <h3 id="saved-heading">Saved charts</h3>
          <p className="hint">Charts you&apos;ve typed in yourself, for people who aren&apos;t on Vertex Point. {ONE_TIME.synastry.label}: <Link href="/synastry">see an example</Link>.</p>
          <SavedFriends friends={saved} me={bigThree(birthFromRow(profile))} myName={profile.name || "You"} max={SAVED_FRIENDS_MAX}
            price={synView.free ? "Free" : compat?.price ?? ONE_TIME.synastry.price}
            plan={perks.compatPerMonth > 0 ? { perMonth: perks.compatPerMonth, remaining: Math.max(0, perks.compatPerMonth - used), extraPrice: ONE_TIME.extra.price, renews } : null} />
        </div>
      </section>
      <p className="narrow hint" style={{ textAlign: "center", paddingBottom: 60 }}><em>For entertainment and self-reflection.</em></p>
    </div>
  );
}
