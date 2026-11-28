import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { birthFromRow } from "@/lib/pipeline";
import { areFriends, compareAccess, CLOSED_REASON, canSeeTodayOf, listFriends } from "@/lib/friendships";
import { FEATURES } from "@/lib/features";
import { TIERS } from "@/lib/config";
import { localDay, personalToday } from "@/lib/today";
import AutoRefresh from "@/components/AutoRefresh";
import TodayCard from "@/components/TodayCard";
import { FriendCompare, PermissionToggle, RemoveFriend } from "@/components/friends/FriendControls";

export const metadata: Metadata = { title: "Friend · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

const REL: Record<string, string> = { friend: "as friends", partner: "as partners", family: "as family" };

/** One friend: what you allow them, your synastry readings together (re-checked on every visit), and the start button */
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
  const access = await compareAccess(user.id, id);
  const { data: readings } = access.ok
    ? await db.from("readings").select("id,relationship,status,delivered_at,created_at").eq("user_id", user.id).eq("friend_id", id).neq("status", "failed").order("created_at", { ascending: false })
    : { data: [] as any[] };
  const writing = (readings ?? []).some(r => !r.delivered_at);

  // Later release: their Today card, only while they share it with you
  let theirDay: Awaited<ReturnType<typeof personalToday>> = null;
  if (FEATURES.friendToday && (await canSeeTodayOf(user.id, id))) {
    const { data: fp } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (fp?.birth_date) theirDay = await personalToday(id, birthFromRow(fp), localDay(fp.timezone)).catch(() => null);
  }

  return (
    <section className="narrow friends-page" style={{ padding: "32px 22px 90px", maxWidth: 620 }}>
      <p className="no-print"><Link href="/friends">← Friends</Link></p>
      <p className="friends-kicker">✦ Friend</p>
      <h1>You + {f.name}</h1>

      {access.ok ? (
        <>
          {(readings ?? []).length > 0 && (
            <ul className="friend-readings">
              {readings!.map(r => (
                <li key={r.id}>{r.delivered_at
                  ? <Link href={`/reading/${r.id}`}>Your synastry {REL[r.relationship ?? ""] ?? ""} →</Link>
                  : <span>Your synastry {REL[r.relationship ?? ""] ?? ""} is being written{r.id === started ? " now" : ""}…</span>}</li>
              ))}
            </ul>
          )}
          <h2 className="sub-h">{(readings ?? []).length ? "Read it another way" : "Open your synastry reading"}</h2>
          <p className="hint">Included with {TIERS.deep.label}: it doesn&apos;t use your monthly readings. {f.name}&apos;s birth details stay private; you&apos;ll see the reading and the connections between your charts.</p>
          <FriendCompare friendId={id} />
          {writing && <AutoRefresh seconds={8} />}
        </>
      ) : (
        <p className="notice">{access.reason === "no_permission" ? `${f.name} hasn't turned on chart comparison with you yet.`
          : access.reason === "not_subscribed" ? <>Synastry with friends is included with <Link href="/dashboard?plan=deep">{TIERS.deep.label}</Link>. {f.name} only needs a free account.</>
          : CLOSED_REASON[access.reason]}</p>
      )}

      {theirDay && (
        <>
          <h2 className="sub-h">{f.name}&apos;s day</h2>
          <TodayCard card={{ ...theirDay.card, title: theirDay.card.title.replace(/\byour\b/, "their"), fromReading: undefined }} kicker={`Shared by ${f.name}`} />
        </>
      )}

      <h2 className="sub-h">What {f.name} can see</h2>
      <PermissionToggle friendId={id} field="compare_allowed" initial={f.iAllowCompare} label={`Let ${f.name} compare charts with me`} hint="(you can turn this off any time; their readings with you close right away)" />
      {FEATURES.friendToday && <PermissionToggle friendId={id} field="share_today" initial={f.iShareToday} label={`Share my Today card with ${f.name}`} />}
      <p style={{ marginTop: 24 }}><RemoveFriend friendId={id} name={f.name} /></p>
      <p className="hint"><em>For entertainment and self-reflection.</em></p>
    </section>
  );
}
