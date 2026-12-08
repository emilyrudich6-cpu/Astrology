import { NextResponse } from "next/server";
import { parseBirth } from "@/lib/validate";
import { synastryCalc } from "@/lib/synastry-doc";
import { toneFor, connectionOf } from "@/lib/relationship";
import { compareText, clientIp } from "@/lib/free-ai";
export const runtime = "nodejs";
export const maxDuration = 60;

/** Full chart comparison between the visitor and any one other person. No account, no payment, and no limit on how many
 *  comparisons a person runs. Nothing is saved here; saving is a member action (/api/compare/save). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const relationship = connectionOf(body.relationship);
  if (!relationship) return NextResponse.json({ error: "Choose the kind of connection first." }, { status: 400 });
  const mine = parseBirth(typeof body.me === "string" ? JSON.parse(body.me || "{}") : body.me ?? {});
  if (!mine.ok) return NextResponse.json({ error: mine.error }, { status: 400 });
  const theirs = parseBirth(body.them ?? body);
  if (!theirs.ok) return NextResponse.json({ error: theirs.error.replace(/^Add a name\./, "Add their name.") }, { status: 400 });
  const v = mine.value, t = theirs.value;
  const me = { name: v.name, date: v.birth_date, time: v.birth_time || null, timezone: v.timezone, latitude: v.latitude, longitude: v.longitude, place: v.birth_place };
  const them = { name: t.name, date: t.birth_date, time: t.birth_time || null, timezone: t.timezone, latitude: t.latitude, longitude: t.longitude, place: t.birth_place };
  let calc;
  try { calc = synastryCalc(me, them, relationship, new Date()); }
  catch { return NextResponse.json({ error: "We couldn't read those birth details. Check them and try again." }, { status: 400 }); }
  const { a, b, note } = calc.header;
  const aspects = calc.aspects.slice(0, 6);
  let text = "";
  try {
    const r = await compareText(JSON.stringify([me.date, me.time, me.latitude, me.longitude, them.date, them.time, them.latitude, them.longitude, relationship]),
      { you: a, them: { ...b, born: undefined }, closest: aspects.map(x => `${x.aspect} (orb ${x.orb})`) }, toneFor(relationship), clientIp(req));
    if ("text" in r) text = r.text;
  } catch (e) { console.error("compare preview", e); }
  return NextResponse.json({ relationship, you: a, founder: b, note, wheels: calc.wheels, aspects, text });
}
