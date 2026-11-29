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
import { birthFromRow } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

export default async function Reading({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/reading/${id}`);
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
  if (!r.body) return <section className="narrow reading"><p>This chart hasn't been written yet.</p></section>;
  if (r.user_id === user.id && !r.read_at) await db.from("readings").update({ read_at: new Date().toISOString() }).eq("id", id);
  // The Deep Dive opens with the chart and its tables, so it needs the owner's birth details
  let chart = null;
  if (r.kind === "natal") {
    const { data: owner } = await db.from("profiles").select("*").eq("id", r.user_id).maybeSingle();
    try { if (owner?.birth_date) chart = natalChart(birthFromRow(owner)); } catch { chart = null; }
  }
  // Deep Dive results: "Compare with a friend", then the "Run synastry with Emily" card (not shown to Emily herself)
  let friendCards = null;
  if (r.kind === "fullchart" && r.user_id === user.id) {
    const { data: me } = await db.from("profiles").select("birth_date,birth_time,latitude,longitude").eq("id", user.id).maybeSingle();
    friendCards = <><CompareWithFriend />{!(me && isEmily(me)) && <EmilyCard />}</>;
  }
  return (
    <section className={`reading ${r.body.startsWith('{"v":') ? "" : "narrow"}`}>
      <p className="narrow no-print"><Link href="/dashboard">Back to My Charts</Link></p>
      {r.kind === "fullchart" && <OpenOnHash />}
      {admin && !r.delivered_at && <div className="notice narrow">Admin preview: not delivered yet (due {new Date(r.deliver_at).toLocaleString()}).</div>}
      {r.body.startsWith('{"v":') ? <ReadingBody body={r.body}>{friendCards}{r.kind === "fullchart" && r.user_id === user.id && <AudioPreorder />}{r.kind === "synastry" && r.user_id === user.id && <PodcastSection userId={user.id} readingId={r.id} />}</ReadingBody>
        : r.kind === "natal" ? <DeepDiveView body={r.body} chart={chart}>{r.user_id === user.id && <AudioPreorder />}</DeepDiveView>
        : <article dangerouslySetInnerHTML={{ __html: md(r.body) }} />}
    </section>
  );
}
