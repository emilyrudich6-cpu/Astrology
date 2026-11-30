// Today: a free daily check-in. With a saved chart it's personal (one standout transit to the viewer's own natal
// chart, the same chart the Deep Dive uses); otherwise, or when the chart can't support a reliable insight, it's a
// general note about the day's sky. Both are worked out for the viewer's local noon and cached for that local day.
import { DateTime } from "luxon";
import { natalChart, BirthData, NatalChart, moonPhase } from "./engine/natal";
import { PLANETS, lonOf, signOf, fmtDeg, angDist, speedOf as speedOfPlanet } from "./engine/core";
import { currentTransits, POINT_THEMES, HOUSE_THEMES } from "./engine/transits";
import { askClaude, textOf } from "./claude";
import { cached, store } from "./free-ai";
import { BRAND } from "./config";

export const DEFAULT_TZ = "America/New_York";

export interface Day { iso: string; label: string; noon: Date; tz: string }
const ordinal = (n: number) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] ?? "th");

/** The viewer's local day; everything on Today is fixed to its noon so it stays the same all day */
export function localDay(tz?: string | null, now = new Date()): Day {
  const zone = tz && DateTime.local().setZone(tz).isValid ? tz : DEFAULT_TZ;
  const d = DateTime.fromJSDate(now).setZone(zone);
  return { iso: d.toISODate()!, label: `${d.toFormat("LLLL")} ${ordinal(d.day)}`, noon: d.set({ hour: 12, minute: 0, second: 0, millisecond: 0 }).toUTC().toJSDate(), tz: zone };
}

/** The viewer's timezone for "today", in one order everywhere: this device (vp_tz cookie) → the saved profile →
 *  the visitor's location (Vercel's x-vercel-ip-timezone) → New York. Guests and members on the same device get the same day. */
export function viewerZone(opts: { cookie?: string | null; profile?: string | null; ip?: string | null }): string {
  for (const z of [opts.cookie, opts.profile, opts.ip]) {
    const zone = z ? decodeURIComponent(z) : null;
    if (zone && DateTime.local().setZone(zone).isValid) return zone;
  }
  return DEFAULT_TZ;
}

export interface TodayCard {
  badge: string;            // the transiting planet, or "The sky"
  title: string;            // "Jupiter in Leo sextiles your North Node"
  text: string;             // one or two short, playful sentences
  details: string[];        // the technical row, shown when expanded
  fromReading?: string;     // the Deep Dive theme it follows up on, when one fit
}

const VERB: Record<string, string> = { conjunction: "crosses", opposition: "opposes", square: "squares", trine: "trines", sextile: "sextiles" };
const ASPECT_WORD: Record<string, string> = { conjunction: "Conjunct", opposition: "Opposite", square: "Square", trine: "Trine", sextile: "Sextile" };
const fmtOrb = (o: number) => `${Math.floor(o)}°${String(Math.round((o % 1) * 60)).padStart(2, "0")}′`;

const SYSTEM = `You write the daily "Today" note for ${BRAND.name}, an astrology app for entertainment and self-reflection.
Voice: playful, warm, specific, modern, like a witty friend who knows astrology. Second person. One or two short sentences, under 40 words total.
Use only the transit and placements given; never invent positions or dates. No emoji, no hashtags, no Markdown.
Never predict health, money outcomes, death, pregnancy or disasters, and never promise outcomes.`;

async function writeLine(prompt: string): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  try {
    const t = textOf(await askClaude({ max_tokens: 200, system: SYSTEM, messages: [{ role: "user", content: prompt }] }));
    return t ? t.replace(/\s+/g, " ").trim() : null;
  } catch (e) { console.error("today", e); return null; }
}

/** The standout transit for this chart today, or null if nothing reliable stands out */
export function standoutTransit(chart: NatalChart, day: Day) {
  const t = currentTransits(chart, day.noon);
  const unreliable = new Set<string>(chart.birth.timeKnown ? [] : ["Moon", "Ascendant", "Midheaven"]); // these move too much without a birth time
  const pick = t.aspectsToNatal.find((a: any) =>
    a.transiting !== "Moon" &&            // the Moon changes aspect within hours; Today should hold all day
    a.aspect !== "quincunx" && a.orb <= 2.5 && !unreliable.has(a.natal));
  if (!pick) return null;
  const sky = t.sky.find((s: any) => s.name === pick.transiting)!;
  const natalHouse = pick.natal === "North Node"
    ? chart.points.find(p => p.name === "North Node (true)")?.house ?? null
    : chart.planets.find(p => p.name === pick.natal)?.house ?? (pick.natal === "Ascendant" ? 1 : pick.natal === "Midheaven" ? 10 : null);
  return { ...pick, transitPosition: sky.position as string, transitSign: signOf(sky.lon) as string, natalHouse: natalHouse as number | null };
}

/** Deep Dive themes the daily note can follow up on (the reading's "ten things that matter most") */
export function deepDiveThemes(body: string | null | undefined): string[] {
  try { return (JSON.parse(body ?? "")?.text?.cheatSheet ?? []).map((x: any) => `${x.lead}: ${x.text}`).slice(0, 10); } catch { return []; }
}

/** The personal card for this viewer today, or null (show the general note instead) */
export async function personalToday(userId: string, birth: BirthData, day: Day, themes: string[] = []): Promise<{ card: TodayCard; chart: NatalChart; standout: { transiting: string; aspect: string; natal: string } } | null> {
  let chart: NatalChart;
  try { chart = natalChart(birth); } catch { return null; }
  const s = standoutTransit(chart, day);
  if (!s) return null;
  const title = `${s.transiting} in ${s.transitSign} ${VERB[s.aspect]} your ${s.natal}`;
  const natalLon = s.natal === "North Node" ? chart.points.find(p => p.name === "North Node (true)")!.lon
    : chart.planets.find(p => p.name === s.natal)?.lon ?? chart.angles?.find(x => x.name === s.natal)?.lon;
  const until = natalLon != null ? activeUntil(s.transiting, natalLon, s.aspect, 2.5, day.noon) : null;
  const details = [s.transitPosition.replace(/'/g, "′"), `${ASPECT_WORD[s.aspect]} natal ${s.natal}`, `Orb ${fmtOrb(s.orb)}`, s.motion === "applying" ? "Building" : "Easing",
    ...(s.natalHouse ? [`${ordinal(s.natalHouse)} house`] : []), ...(until ? [`Active until ${dayLabel(until, day.tz)}`] : [])];
  // Same viewer, same day, same transit: same words all day
  const key = `today1:${userId}:${day.iso}:${s.transiting}:${s.aspect}:${s.natal}`;
  let raw = await cached(key);
  if (!raw) {
    const line = await writeLine(
      `Today's standout transit for this person: transiting ${s.transiting} at ${s.transitPosition} makes a ${s.aspect} to their natal ${s.natal}` +
      `${s.natalHouse ? ` in their ${ordinal(s.natalHouse)} house (${HOUSE_THEMES[s.natalHouse]})` : ""} (orb ${s.orb}°, ${s.motion}). Natal ${s.natal} is about ${(POINT_THEMES[s.natal] ?? []).join(", ")}.` +
      (themes.length ? `\nThis person's Deep Dive named these themes. If one clearly fits this transit, follow up on it in your sentence and reply on a first line "THEME: <its lead, verbatim>", then the note on the next line. If none fits, write only the note.\n${themes.join("\n")}` : "") +
      `\nWrite the note: name what it might feel like or look like today, playfully.`);
    raw = line ?? fallbackLine(s);
    await store(key, raw);
  }
  const m = raw.match(/^THEME:\s*(.+?)\s{1,}(.+)$/s);
  return { chart, standout: { transiting: s.transiting, aspect: s.aspect, natal: s.natal }, card: { badge: s.transiting, title, text: (m ? m[2] : raw).trim(), details, fromReading: m ? m[1].trim() : undefined } };
}

function fallbackLine(s: { transiting: string; aspect: string; natal: string }) {
  const area = (POINT_THEMES[s.natal] ?? ["what matters to you"])[0];
  const mood = ["trine", "sextile"].includes(s.aspect) ? "the easy door is open" : s.aspect === "conjunction" ? "it's front and center" : "a little friction is doing you a favor";
  return `${s.transiting} ${VERB[s.aspect]} your ${s.natal} today, so with ${area}, ${mood}. Lean in, then take notes.`;
}

/** The general note for everyone without a usable chart: the Moon's sign and phase, and the day's closest planet aspect */
export async function generalToday(day: Day): Promise<TodayCard> {
  const lons = Object.fromEntries(PLANETS.map(p => [p, lonOf(p, day.noon)])) as Record<string, number>;
  const phase = moonPhase(lons.Sun, lons.Moon);
  const moonSign = signOf(lons.Moon);
  let best: { a: string; b: string; aspect: string; orb: number } | null = null;
  const slow = PLANETS.filter(p => p !== "Moon");
  for (let i = 0; i < slow.length; i++) for (let j = i + 1; j < slow.length; j++) {
    const sep = angDist(lons[slow[i]], lons[slow[j]]);
    for (const [name, angle] of [["conjunction", 0], ["sextile", 60], ["square", 90], ["trine", 120], ["opposition", 180]] as const) {
      const orb = Math.abs(sep - angle);
      if (orb <= 2 && (!best || orb < best.orb)) best = { a: slow[i], b: slow[j], aspect: name, orb };
    }
  }
  const title = best ? `${best.a} ${VERB[best.aspect]} ${best.b}` : `The Moon in ${moonSign}`;
  const details = [`Moon in ${moonSign}`, `${phase.phase}, ${phase.illumination}% lit`,
    ...(best ? [`${best.a} ${fmtDeg(lons[best.a]).replace(/'/g, "′")}`, `${best.b} ${fmtDeg(lons[best.b]).replace(/'/g, "′")}`, `Orb ${fmtOrb(best.orb)}`] : [])];
  const key = `today-general1:${day.iso}`;
  let text = await cached(key);
  if (!text) {
    text = (await writeLine(`Today's sky for everyone: the Moon is in ${moonSign} (${phase.phase}, ${phase.illumination}% lit)` +
      (best ? `, and ${best.a} makes a ${best.aspect} to ${best.b} (orb ${best.orb.toFixed(1)}°).` : ".") +
      ` Write a general note for anyone, not tied to a personal chart.`))
      ?? `The Moon is in ${moonSign} and ${phase.waxing ? "growing" : "thinning"}${best ? `, while ${best.a} and ${best.b} ${best.aspect === "trine" || best.aspect === "sextile" ? "play nicely" : "test each other"}` : ""}. Pick one thing and give it your full attention.`;
    await store(key, text);
  }
  return { badge: "The sky", title, text, details };
}

/** Later release: "You two today", a short note from one transit that touches both charts today */
export function pairTodayLine(a: NatalChart, b: NatalChart, day: Day, nameB: string): string | null {
  const pick = (c: NatalChart) => currentTransits(c, day.noon).aspectsToNatal
    .filter((x: any) => x.transiting !== "Moon" && x.aspect !== "quincunx" && x.orb <= 2.5 && (c.birth.timeKnown || !["Moon", "Ascendant", "Midheaven"].includes(x.natal)));
  const ta = pick(a), tb = pick(b);
  for (const x of ta) {
    const y = tb.find((z: any) => z.transiting === x.transiting);
    if (!y) continue;
    const easy = (k: string) => ["trine", "sextile"].includes(k);
    const tone = easy(x.aspect) && easy(y.aspect) ? "an easy day to make plans together"
      : !easy(x.aspect) && !easy(y.aspect) ? "a day to be patient with each other" : "one of you may feel it more, so check in";
    return `${x.transiting} touches your ${x.natal} and ${nameB}'s ${y.natal} today: ${tone}.`;
  }
  return null;
}

// ---------- More of Today: other active transits, the Moon, retrogrades ----------
const ASPECT_ANGLE: Record<string, number> = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 };
const dayLabel = (d: Date, tz: string) => DateTime.fromJSDate(d).setZone(tz).toFormat("LLL d");

/** How long a transit stays within orb: it stays on Today until then */
export function activeUntil(planet: string, natalLon: number, aspect: string, orbLimit: number, from: Date): Date | null {
  const angle = ASPECT_ANGLE[aspect];
  if (angle == null) return null;
  for (let i = 1; i <= 400; i++) {
    const d = new Date(from.getTime() + i * 864e5);
    if (Math.abs(angDist(lonOf(planet as any, d), natalLon) - angle) > orbLimit) return new Date(d.getTime() - 864e5);
  }
  return null;
}

const SHORT: Record<string, Record<string, string>> = {
  easy: { Sun: "You're easy to read today, in a good way.", Mercury: "Words come out right. Send the message.", Venus: "Charm is cheap today. Spend it.", Mars: "Energy with direction. Start the thing.", Jupiter: "Say yes to the small invitation.", Saturn: "Steady effort pays off quietly.", Uranus: "A small surprise works in your favor.", Neptune: "Trust the hunch, check the details.", Pluto: "Quiet power. You don't need to push." },
  hard: { Sun: "Ego bruises easily today. Don't take the bait.", Mercury: "Read it twice before you hit send.", Venus: "Wants and budget may argue.", Mars: "Short fuse risk. Move your body first.", Jupiter: "Watch for overdoing it.", Saturn: "Something asks for patience. Give it a little.", Uranus: "Plans may wobble. Leave room.", Neptune: "Things are blurry. Don't sign anything vague.", Pluto: "Old feelings resurface. Notice, don't spiral." },
};

export function moreToday(chart: NatalChart, day: Day, standout: { transiting: string; aspect: string; natal: string } | null): TodayCard[] {
  const cards: TodayCard[] = [];
  const t = currentTransits(chart, day.noon);
  const unreliable = new Set<string>(chart.birth.timeKnown ? [] : ["Moon", "Ascendant", "Midheaven"]);
  const targets = Object.fromEntries([...chart.planets.map(p => [p.name, p.lon]), ...(chart.angles ?? []).map(a => [a.name, a.lon]), ["North Node", chart.points.find(p => p.name === "North Node (true)")!.lon]]) as Record<string, number>;
  const seen = new Set(standout ? [standout.transiting] : []);
  for (const a of t.aspectsToNatal as any[]) {
    if (cards.length >= 2) break;
    if (a.transiting === "Moon" || a.aspect === "quincunx" || a.orb > 2.5 || unreliable.has(a.natal) || seen.has(a.transiting) || targets[a.natal] == null) continue;
    seen.add(a.transiting);
    const until = activeUntil(a.transiting, targets[a.natal], a.aspect, 2.5, day.noon);
    const sky = t.sky.find((s: any) => s.name === a.transiting)!;
    cards.push({ badge: a.transiting, title: `${a.transiting} in ${signOf(sky.lon)} ${VERB[a.aspect]} your ${a.natal}`,
      text: SHORT[["trine", "sextile"].includes(a.aspect) ? "easy" : "hard"][a.transiting] ?? "Worth noticing today.",
      details: [`${ASPECT_WORD[a.aspect]} natal ${a.natal}`, `Orb ${fmtOrb(a.orb)}`, ...(until ? [`Active until ${dayLabel(until, day.tz)}`] : [])] });
  }
  // The Moon: phase and sign, plus a same-day conjunction to a natal planet when the birth time is known
  const moon = t.sky.find((s: any) => s.name === "Moon")!;
  const hit = chart.birth.timeKnown ? chart.planets.find(p => p.name !== "Moon" && angDist(p.lon, moon.lon) <= 3) : undefined;
  cards.push({ badge: "The Moon", title: `${t.moonPhase.phase} in ${signOf(moon.lon)}`,
    text: hit ? `The Moon crosses your ${hit.name} today: ${(POINT_THEMES[hit.name] ?? ["it"])[0]} is close to the surface.` : `${t.moonPhase.waxing ? "Building" : "Releasing"} energy, ${t.moonPhase.illumination}% lit. ${t.moonPhase.waxing ? "Add, start, reach out." : "Clear, finish, let go."}`,
    details: [`Moon ${moon.position.replace(/'/g, "′")}`, `${t.moonPhase.illumination}% lit`] });
  // Retrogrades in effect today, with when each turns direct
  const retro = (["Mercury", "Venus", "Mars", "Jupiter", "Saturn"] as const).filter(p => speedOfPlanet(p, day.noon) < 0);
  if (retro.length) {
    const first = retro[0];
    let direct: Date | null = null;
    for (let i = 1; i <= 160 && !direct; i++) { const d = new Date(day.noon.getTime() + i * 864e5); if (speedOfPlanet(first, d) >= 0) direct = d; }
    cards.push({ badge: "Retrograde", title: retro.length === 1 ? `${first} is retrograde` : `${retro.join(", ")} are retrograde`,
      text: first === "Mercury" ? "Revisit, re-read, reconnect. New launches can wait a beat." : first === "Venus" ? "Old flames and old tastes come back for review." : first === "Mars" ? "Redirect energy instead of forcing it." : "A slower season for this part of life: review before you push.",
      details: [direct ? `${first} turns direct ${dayLabel(direct, day.tz)}` : `${first} retrograde`] });
  }
  return cards;
}
