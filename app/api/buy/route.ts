import { NextResponse, after } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { parseBirth } from "@/lib/validate";
import { claimFreeSynastry, claimFreeDeepDive, BLACK_FRIDAY, LAUNCH_DEEPDIVE } from "@/lib/promo";
import { writeNow } from "@/lib/pipeline";
import { emilyPersonRow } from "@/lib/emily";
import { connectionOf, type Connection } from "@/lib/relationship";
import { compareAccess, CLOSED_REASON, pairKey, isSubscriber } from "@/lib/friendships";

export const maxDuration = 300; // a free reading is written right after this responds

/** Only the two free charts are started here. Nothing is charged: the Stripe checkout for the retired one-time
 *  products is gone. Existing paid orders are still fulfilled by the Stripe webhook (lib/fulfil.ts). */
const RETIRED = "That's no longer sold. Your free Deep Dive and free chart comparison are on Charts & Plans.";
const CHOOSE = "Choose what kind of connection this is first.";

/** A saved comparison of the same two charts counts only when it is the same connection. Older rows without one still count. */
const sameConnection = (stored: unknown, wanted: Connection) => {
  const c = connectionOf(stored);
  return c === null || c === wanted;
};

export async function POST(req: Request) {
  const [user, body] = await Promise.all([currentUser(), req.json().catch(() => ({}))]);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const product = body.product as string;
  if (product !== "deepdive" && product !== "synastry") return NextResponse.json({ error: RETIRED }, { status: 410 });

  const db = supabaseAdmin();
  const { data: p } = await db.from("profiles").select("birth_date,birth_time,latitude,longitude,timezone,tier").eq("id", user.id).single();
  if (!p?.birth_date) return NextResponse.json({ error: "Add your birth details first." }, { status: 400 });

  if (product === "deepdive") {
    // One Free Deep Dive per account: a report they already have is opened, not written again
    const { data: have } = await db.from("readings").select("id").eq("user_id", user.id).eq("kind", "fullchart").neq("status", "failed").limit(1);
    if (have?.length) return NextResponse.json({ error: "You already have your Deep Dive. It's in My Charts." }, { status: 400 });
    const readingId = await claimFreeDeepDive(user.id);
    if (!readingId) return NextResponse.json({ error: "Your free Deep Dive is already used." }, { status: 400 });
    after(() => writeNow([readingId]));
    return NextResponse.json({ url: `/dashboard?bought=${LAUNCH_DEEPDIVE.product}` });
  }

  // Every synastry run needs the connection picked after the details (one of five). Nothing is defaulted.
  const relationship = connectionOf(body.relationship);
  if (!relationship) return NextResponse.json({ error: CHOOSE }, { status: 400 });

  // Chart comparison with a friend on Vertex Point: members only, no birth details re-entered, no charge.
  // Sharing is checked on every request: if the friend has turned it off, nothing opens.
  if (typeof body.friend_account_id === "string" && body.friend_account_id) {
    if (!isSubscriber(p.tier)) return NextResponse.json({ error: "Comparing with a friend is part of Vertex Point Monthly." }, { status: 402 });
    const fid = body.friend_account_id;
    const access = await compareAccess(user.id, fid);
    if (!access.ok) return NextResponse.json({ error: CLOSED_REASON[access.reason] }, { status: 403 });
    const chartKey = pairKey(access.viewer, access.friend);
    const { data: have } = await db.from("readings").select("id,relationship").eq("user_id", user.id).eq("chart_key", chartKey).neq("status", "failed").limit(20);
    const same = (have ?? []).find(h => sameConnection(h.relationship, relationship));
    if (same) return NextResponse.json({ url: `/friends/${fid}?reading=${same.id}` }); // one per pair and connection: already theirs
    const { data: r } = await db.from("readings").insert({
      user_id: user.id, kind: "synastry", friend_id: fid, relationship, chart_key: chartKey,
      title: `You & ${access.friend.name || "your friend"}`, deliver_at: new Date().toISOString(), paid: true,
    }).select("id").single();
    if (!r) return NextResponse.json({ error: "Couldn't start it. Try again." }, { status: 500 });
    after(() => writeNow([r.id]));
    return NextResponse.json({ url: `/friends/${fid}?reading=${r.id}` });
  }

  // Free Chart Comparison from birth details, a saved chart, or "Run with Emily": one free per account
  let personId: string;
  if (body.preset === "emily") {
    const row = emilyPersonRow();
    if (!row) return NextResponse.json({ error: "This isn't available right now." }, { status: 400 });
    const { data: person } = await db.from("people").insert({ user_id: user.id, purchased: true, ...row, relationship }).select("id").single();
    if (!person) return NextResponse.json({ error: "Couldn't start it. Try again." }, { status: 500 });
    personId = person.id;
  } else if (typeof body.friend_id === "string" && body.friend_id) {
    const { data: friend } = await db.from("people").select("id").eq("id", body.friend_id).eq("user_id", user.id).eq("purchased", false).maybeSingle();
    if (!friend) return NextResponse.json({ error: "We couldn't find that friend. Go back and try again." }, { status: 404 });
    await db.from("people").update({ relationship }).eq("id", friend.id);
    personId = friend.id;
  } else {
    const parsed = parseBirth(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { data: person } = await db.from("people").insert({ user_id: user.id, relationship, purchased: true, ...parsed.value }).select("id").single();
    if (!person) return NextResponse.json({ error: "Couldn't save their details. Try again." }, { status: 500 });
    personId = person.id;
  }

  // One per pair and connection: if this account already has that comparison for these two charts, open it
  const { data: person } = await db.from("people").select("birth_date,birth_time,latitude,longitude,timezone").eq("id", personId).maybeSingle();
  const chartKey = person ? pairKey(p, person) : undefined;
  if (chartKey) {
    const { data: have } = await db.from("readings").select("id,delivered_at,relationship").eq("user_id", user.id).eq("chart_key", chartKey).neq("status", "failed").limit(20);
    const same = (have ?? []).find(h => sameConnection(h.relationship, relationship));
    if (same) return NextResponse.json({ url: same.delivered_at ? `/reading/${same.id}` : "/dashboard" });
  }

  const readingId = await claimFreeSynastry(user.id, personId, chartKey, relationship);
  if (!readingId) return NextResponse.json({ error: "Your free chart comparison is already used. Vertex Point Monthly adds comparisons with friends who share their chart." }, { status: 402 });
  after(() => writeNow([readingId]));
  return NextResponse.json({ url: `/dashboard?bought=${BLACK_FRIDAY.product}` });
}
