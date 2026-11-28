import { NextResponse } from "next/server";
import { parseBirth } from "@/lib/validate";
import { founderBirth } from "@/lib/emily";
import { synastryCalc } from "@/lib/synastry-doc";
import { isWho, toneFor } from "@/lib/relationship";
import { founderText, clientIp } from "@/lib/free-ai";
export const runtime = "nodejs";
export const maxDuration = 60;

/** Founder preview on /synastry: no account. The visitor sends only their own birth details; the founder's come from
 *  the server, and only their chart positions (never name, date, time or place) are sent back. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!isWho(body.relationship)) return NextResponse.json({ error: "Choose who this is to you." }, { status: 400 });
  const parsed = parseBirth(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const founder = founderBirth();
  if (!founder) return NextResponse.json({ error: "This isn't available right now." }, { status: 503 });
  const v = parsed.value;
  const me = { name: v.name, date: v.birth_date, time: v.birth_time || null, timezone: v.timezone, latitude: v.latitude, longitude: v.longitude, place: v.birth_place };
  let calc;
  try { calc = synastryCalc(me, founder, body.relationship, new Date(), { privateB: true }); }
  catch { return NextResponse.json({ error: "We couldn't read those birth details. Check them and try again." }, { status: 400 }); }
  const { a, b, note } = calc.header;
  const aspects = calc.aspects.slice(0, 6);
  let text = "";
  try {
    const r = await founderText(JSON.stringify([me.date, me.time, me.latitude, me.longitude, body.relationship]),
      { you: a, founder: { ...b, born: undefined }, closest: aspects.map(x => `${x.aspect} (orb ${x.orb})`) }, toneFor(body.relationship), clientIp(req));
    if ("text" in r) text = r.text;
  } catch (e) { console.error("founder preview", e); }
  return NextResponse.json({ relationship: body.relationship, you: a, founder: b, note, wheels: calc.wheels, aspects, text });
}
