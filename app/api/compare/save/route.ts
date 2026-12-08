import { NextResponse, after } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { parseBirth } from "@/lib/validate";
import { isSubscriber, pairKey } from "@/lib/friendships";
import { connectionOf } from "@/lib/relationship";
import { writeNow } from "@/lib/pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Save a free comparison to My Charts. Members only (Vertex Point Monthly). The account's own saved chart is the first
 *  person, so the birth details sent for "me" must match it. Nothing here is free-limited: saving is a membership feature. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const db = supabaseAdmin();
  const { data: p } = await db.from("profiles").select("birth_date,birth_time,latitude,longitude,timezone,tier").eq("id", user.id).maybeSingle();
  if (!p || !isSubscriber(p.tier)) return NextResponse.json({ error: "Saving comparisons to My Charts is part of Vertex Point Monthly." }, { status: 402 });
  if (!p.birth_date) return NextResponse.json({ error: "Add your birth details to your account first." }, { status: 400 });
  const relationship = connectionOf(body.relationship);
  if (!relationship) return NextResponse.json({ error: "Choose the kind of connection first." }, { status: 400 });
  const mine = body.me ?? {};
  const hm = (s: unknown) => (s ? String(s).slice(0, 5) : null); // Postgres may return HH:MM:SS
  if (mine.birth_date !== p.birth_date || hm(mine.birth_time) !== hm(p.birth_time))
    return NextResponse.json({ error: "Save comparisons from your own saved chart. These birth details don't match the ones on your account." }, { status: 400 });
  const theirs = parseBirth(body.them ?? {});
  if (!theirs.ok) return NextResponse.json({ error: theirs.error }, { status: 400 });
  const t = theirs.value;
  const chartKey = pairKey(p, t);
  const { data: have } = await db.from("readings").select("id,delivered_at,relationship").eq("user_id", user.id).eq("chart_key", chartKey).neq("status", "failed").limit(20);
  const same = (have ?? []).find(h => connectionOf(h.relationship) === relationship);
  if (same) return NextResponse.json({ ok: true, already: true, url: same.delivered_at ? `/reading/${same.id}` : "/dashboard" });
  const { data: person } = await db.from("people").insert({ user_id: user.id, relationship, purchased: true, ...t }).select("id").single();
  if (!person) return NextResponse.json({ error: "Couldn't save their details. Try again." }, { status: 500 });
  const { data: r } = await db.from("readings").insert({
    user_id: user.id, kind: "synastry", person_id: person.id, relationship, chart_key: chartKey,
    title: "Your synastry reading", deliver_at: new Date().toISOString(), paid: true,
  }).select("id").single();
  if (!r) return NextResponse.json({ error: "Couldn't save it. Try again." }, { status: 500 });
  after(() => writeNow([r.id]));
  return NextResponse.json({ ok: true, url: "/dashboard" });
}
