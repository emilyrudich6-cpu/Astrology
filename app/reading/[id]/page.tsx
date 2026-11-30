import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { currentUser, isAdmin, supabaseAdmin } from "@/lib/supabase";
import { md } from "@/lib/markdown";
import ReadingBody from "@/components/reading/ReadingBody";
import DeepDiveView from "@/components/reading/DeepDiveView";
import AudioPreorder from "@/components/AudioPreorder";
import OpenOnHash from "@/components/reading/OpenOnHash";
import PodcastSection from "@/components/PodcastSection";
import EmilyCard, { CompareWithFriend } from "@/components/EmilyCard";
import { isEmily } from "@/lib/emily";
import { compareAccess, CLOSED_REASON } from "@/lib/friendships";
import { natalChart } from "@/lib/engine/natal";
import RetryReading from "@/components/RetryReading";
import RefreshContext from "@/components/reading/RefreshContext";
import SynastryJournal from "@/components/reading/SynastryJournal";
import { journalAccess, journalState } from "@/lib/synastry-journal";
import { contextStatus } from "@/lib/natal-context-server";
import FixedStarsList from "@/components/reading/FixedStarsList";
import { natalStars } from "@/lib/fixed-stars";
import { starOverlayFor } from "@/lib/shared-stars-server";
import { isBlank, sameReport, displayTitle } from "@/lib/reading-status";
import { birthFromRow } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

export default async function Reading({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ open?: string }> }) {
  const { id } = await params;
  const { open } = await searchParams;
  const user = await currentUser();
  // Keep the section to open (e.g. the timeline) through sign-in
  if (!user) redirect(`/login?next=${encodeURIComponent(`/reading/${id}${open && /^[a-z0-9-]+$/.test(open) ? `?open=${open}` : ""}`)}`);
  const db = supabaseAdmin();
  const { data: r } = await db.from("readings").select("*").eq("id", id).maybeSingle();
  const admin = isAdmin(user.email);
  if (!r || (!admin && (r.user_id !== user.id || !r.delivered_at))) notFound();
  // Friend synastry: friendship, the friend's permission and the membership are checked every time it's opened
  if (r.friend_id) {
    const access = await compareAccess(r.user_id, r.friend_id);
    if (!access.ok) return (
      <section className="narrow reading">
        <p className="no-print"><Link href="/friends">Back to Friends</Link></p>
        <h1 style={{ fontSize: "var(--step-2)" }}>This chart is closed</h1>
        <p>{CLOSED_REASON[access.reason]}</p>
      </section>
    );
  }
  if (isBlank(r.body)) {
    // Say what state it's in instead of a dead end: failed or empty can be written again for free; a newer ready copy opens directly
    const { data: newer } = r.user_id === user.id ? await db.from("readings").select("id,kind,person_id,friend_id,delivered_at,title,created_at")
      .eq("user_id", user.id).not("delivered_at", "is", null).not("body", "is", null).neq("body", "").neq("id", id).order("delivered_at", { ascending: false }).limit(50) : { data: [] as any[] };
    const ready = (newer ?? []).find(n => sameReport(n, r));
    return (
      <section className="narrow reading">
        <p className="no-print"><Link href="/dashboard">Back to My Charts</Link></p>
        <h1 style={{ fontSize: "var(--step-2)" }}>{displayTitle(r)}</h1>
        {r.status === "failed" || r.delivered_at
          ? <p className="notice" role="status">This copy didn&apos;t finish writing, so there&apos;s nothing to show here. {ready ? "Your finished one is ready." : "You can write it again. It's free: nothing is charged again."}</p>
          : <p className="notice" role="status">This is still being written. It appears in My Charts as soon as it&apos;s ready.</p>}
        {ready ? <p><Link className="btn hot-pink" href={`/reading/${ready.id}`}>Open {displayTitle(ready)}</Link></p>
          : r.user_id === user.id && (r.status === "failed" || r.delivered_at) ? <RetryReading id={r.id} label="Write it again · Free" /> : null}
      </section>
    );
  }
  if (r.user_id === user.id && !r.read_at) await db.from("readings").update({ read_at: new Date().toISOString() }).eq("id", id);
  // The Deep Dive opens with the chart and its tables, so it needs the owner's birth details
  let chart = null;
  let natalStarList: ReturnType<typeof natalStars> | null = null;
  if (r.kind === "natal") {
    const { data: owner } = await db.from("profiles").select("*").eq("id", r.user_id).maybeSingle();
    try { if (owner?.birth_date) { chart = natalChart(birthFromRow(owner)); natalStarList = natalStars(birthFromRow(owner)); } } catch { chart = null; }
  }
  // Deep Dive results: "Compare with a friend", then the "Run synastry with Emily" card (not shown to Emily herself)
  let friendCards = null;
  if (r.kind === "fullchart" && r.user_id === user.id) {
    const { data: me } = await db.from("profiles").select("birth_date,birth_time,latitude,longitude").eq("id", user.id).maybeSingle();
    friendCards = <><CompareWithFriend />{!(me && isEmily(me)) && <EmilyCard />}</>;
  }
  // Synastry with natal context: a friend's context shows only while they still allow it (checked every time it's
  // opened); a revoked permission hides that part and keeps the rest of the comparison. The owner can refresh it free.
  let body: string = r.body;
  let refresh = false;
  let starOverlay: Awaited<ReturnType<typeof starOverlayFor>> = null;
  if (r.kind === "synastry" && body.startsWith('{"v":"synastry') && r.user_id === user.id) {
    try {
      const doc = JSON.parse(body);
      const { data: me } = await db.from("profiles").select("*").eq("id", user.id).maybeSingle();
      const st = await contextStatus(r, doc, me);
      if (doc.calc?.emphasis?.refs?.b?.ref?.startsWith("friend:") && !st.friendAllowed) {
        delete doc.calc.emphasis; delete doc.text.standout;
        body = JSON.stringify(doc);
      }
      refresh = st.canRefresh;
      starOverlay = await starOverlayFor(r, doc, user.id).catch(() => null);
    } catch { /* an unreadable doc renders as before */ }
  }
  // Journal: only the author, checked on the server (the other person and admins never get it). Needs supabase/012.
  const journal = r.kind === "synastry" && r.user_id === user.id && (await journalAccess(user.id, r.id)).ok
    ? await journalState(user.id, r.id, r.body).catch(() => null) : null;
  return (
    <section className={`reading ${r.body.startsWith('{"v":') ? "" : "narrow"}`}>
      <p className="narrow no-print"><Link href="/dashboard">Back to My Charts</Link></p>
      {r.kind === "fullchart" && <OpenOnHash />}
      {admin && !r.delivered_at && <div className="notice narrow">Admin preview: not delivered yet (due {new Date(r.deliver_at).toLocaleString()}).</div>}
      {refresh && <div className="narrow"><RefreshContext id={r.id} /></div>}
      {body.startsWith('{"v":') ? <ReadingBody body={body} stars={starOverlay}>{friendCards}{r.kind === "fullchart" && r.user_id === user.id && <AudioPreorder />}{r.kind === "synastry" && r.user_id === user.id && <PodcastSection userId={user.id} readingId={r.id} />}</ReadingBody>
        : r.kind === "natal" ? <><DeepDiveView body={r.body} chart={chart}>{r.user_id === user.id && <AudioPreorder />}</DeepDiveView>
          {natalStarList && <div className="narrow"><FixedStarsList rows={natalStarList.contacts.map(x => ({ star: x.star, on: x.point, orb: x.orb, flavour: x.flavour }))} orbRule={natalStarList.orbRule} timeKnown={natalStarList.timeKnown} /></div>}</>
        : <article dangerouslySetInnerHTML={{ __html: md(r.body) }} />}
      {journal?.available && <div className="narrow"><SynastryJournal readingId={r.id} notes={journal.notes} reflection={journal.reflection} pending={journal.pending} failed={journal.failed} upToDate={journal.upToDate} /></div>}
    </section>
  );
}
