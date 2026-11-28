// Today: a free daily check-in. With a saved chart it's personal (one standout transit to the viewer's own natal
// chart, the same chart the Deep Dive uses); otherwise, or when the chart can't support a reliable insight, it's a
// general note about the day's sky. Both are worked out for the viewer's local noon and cached for that local day.
import { DateTime } from "luxon";
import { natalChart, BirthData, NatalChart, moonPhase } from "./engine/natal";
import { PLANETS, lonOf, signOf, fmtDeg, angDist } from "./engine/core";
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
export async function personalToday(userId: string, birth: BirthData, day: Day, themes: string[] = []): Promise<{ card: TodayCard; chart: NatalChart } | null> {
  let chart: NatalChart;
  try { chart = natalChart(birth); } catch { return null; }
  const s = standoutTransit(chart, day);
  if (!s) return null;
  const title = `${s.transiting} in ${s.transitSign} ${VERB[s.aspect]} your ${s.natal}`;
  const details = [s.transitPosition.replace(/'/g, "′"), `${ASPECT_WORD[s.aspect]} natal ${s.natal}`, `Orb ${fmtOrb(s.orb)}`, s.motion === "applying" ? "Building" : "Easing",
    ...(s.natalHouse ? [`${ordinal(s.natalHouse)} house`] : [])];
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
  return { chart, card: { badge: s.transiting, title, text: (m ? m[2] : raw).trim(), details, fromReading: m ? m[1].trim() : undefined } };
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
