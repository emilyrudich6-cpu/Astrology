// Destiny Connections and the short friend readings, from the same chart engine as everything else.
// Rules (from the Fate & Destiny markers method):
//  - Markers: North Node, South Node, Vertex (and its other end, the Anti-Vertex).
//  - A contact is a conjunction or opposition within 2° of a marker. An opposition to one end of an axis is the
//    same contact as a conjunction to the other end, so each contact is counted once, on the end it sits on.
//  - The same contact seen from both sides (their North Node on yours, yours on theirs) counts as one match.
//  - Without a reliable birth time: no Vertex, angles or Part of Fortune, and anything else must hold all day.
import { natalChart, BirthData, NatalChart } from "./engine/natal";
import { angDist, norm360, signOf, vertexOf } from "./engine/core";

const D = 2; // marker orb, degrees
export const GENERATIONAL = new Set(["Uranus", "Neptune", "Pluto"]);
export const fmtOrb = (o: number) => `${Math.floor(o)}°${String(Math.round((o % 1) * 60)).padStart(2, "0")}′`;

export interface Person { name: string; birth: BirthData }
interface Pt { name: string; lon: number }
interface Chart { name: string; timeKnown: boolean; variants: Pt[][] } // the person's points, at birth (or across the day)

/** A person's points. With a birth time: one set, angles and Vertex included. Without: noon, 00:00 and 23:59,
 *  and only points that exist without a time. */
function chartOf(p: Person): Chart {
  const make = (b: BirthData): Pt[] => {
    const c = natalChart(b);
    const pts: Pt[] = c.planets.map(x => ({ name: x.name, lon: x.lon }));
    pts.push({ name: "North Node", lon: c.points.find(x => x.name === "North Node (true)")!.lon });
    if (b.time && c.angles) {
      const asc = c.angles.find(a => a.name === "Ascendant")!.lon, mc = c.angles.find(a => a.name === "Midheaven")!.lon;
      pts.push({ name: "Ascendant", lon: asc }, { name: "Midheaven", lon: mc }, { name: "Vertex", lon: vertexOf(new Date(c.birth.utc), b.latitude, b.longitude) });
    }
    return pts;
  };
  if (p.birth.time) return { name: p.name, timeKnown: true, variants: [make(p.birth)] };
  return { name: p.name, timeKnown: false, variants: [make({ ...p.birth, time: null }), make({ ...p.birth, time: "00:00" }), make({ ...p.birth, time: "23:59" })].map(v => v.filter(x => !["Ascendant", "Midheaven", "Vertex"].includes(x.name))) };
}
const at = (c: Chart, i: number, name: string) => c.variants[i].find(x => x.name === name)?.lon;

export type Tab = "north" | "south" | "vertex";
export interface DestinyRow {
  tab: Tab; from: string; point: string; marker: string; aspect: "conjunct"; orb: number; orbText: string;
  generational: boolean; approximate: boolean; mutual: boolean; text: string;
}

const MARKER_LABEL: Record<string, string> = { north: "North Node", south: "South Node", vertex: "Vertex", anti: "Anti-Vertex" };
const MEANS: Record<string, string> = {
  north: "growth and the direction you're heading", south: "the familiar: comfort, old habits and a known-you-forever feeling",
  vertex: "fate: turning points, and people who seem to find you", anti: "the other end of the fate axis: how you show up when those moments come",
};
const FLAVOR: Record<string, string> = {
  Sun: "who they are", Moon: "their feelings", Mercury: "conversations with them", Venus: "their affection and taste", Mars: "their drive",
  Jupiter: "their encouragement", Saturn: "their lessons and staying power", Uranus: "surprise and change", Neptune: "dreams and ideals",
  Pluto: "intensity and transformation", "North Node": "their own direction", Ascendant: "how they show up", Midheaven: "their public path",
  Vertex: "their own fate point",
};
const MINE: Record<string, string> = {
  Sun: "who you are", Moon: "your feelings", Mercury: "conversations with you", Venus: "your affection and taste", Mars: "your drive",
  Jupiter: "your encouragement", Saturn: "your lessons and staying power", Uranus: "surprise and change", Neptune: "dreams and ideals",
  Pluto: "intensity and transformation", "North Node": "your own direction", Ascendant: "how you show up", Midheaven: "your public path",
  Vertex: "your own fate point",
};
const MEANS_THEIRS: Record<string, string> = {
  north: "their growth and the direction they're heading", south: "their familiar side: comfort, old habits and a known-you-forever feeling",
  vertex: "their fate point: turning points, and people who seem to find them", anti: "the other end of their fate axis",
};

/** Contacts from `src`'s points to `dst`'s markers. Each contact sits on the end of the axis it's conjunct to. */
function contacts(src: Chart, dst: Chart, srcIsThem: boolean): Omit<DestinyRow, "mutual">[] {
  const out: Omit<DestinyRow, "mutual">[] = [];
  const axes: { key: "north" | "vertex"; other: "south" | "anti"; lonAt: (i: number) => number | undefined }[] = [
    { key: "north", other: "south", lonAt: i => at(dst, Math.min(i, dst.variants.length - 1), "North Node") },
    ...(dst.timeKnown ? [{ key: "vertex" as const, other: "anti" as const, lonAt: (_: number) => at(dst, 0, "Vertex") }] : []),
  ];
  for (const p of src.variants[0]) {
    for (const ax of axes) {
      // across every variant of both charts, the contact must stay within orb of the same end
      const n = Math.max(src.variants.length, dst.variants.length);
      let end: string | null = null, orb0 = 0, ok = true;
      for (let i = 0; i < n && ok; i++) {
        const pl = at(src, Math.min(i, src.variants.length - 1), p.name), ml = ax.lonAt(i);
        if (pl == null || ml == null) { ok = false; break; }
        const d = angDist(pl, ml);
        const thisEnd = d <= D ? ax.key : Math.abs(d - 180) <= D ? ax.other : null;
        if (!thisEnd || (end && end !== thisEnd)) { ok = false; break; }
        end = thisEnd; if (i === 0) orb0 = thisEnd === ax.key ? d : Math.abs(d - 180);
      }
      if (!ok || !end) continue;
      const tab: Tab = end === "north" ? "north" : end === "south" ? "south" : "vertex";
      const whose = srcIsThem ? `${src.name}'s ${p.name}` : `Your ${p.name}`;
      const target = srcIsThem ? `your ${MARKER_LABEL[end]}` : `${dst.name}'s ${MARKER_LABEL[end]}`;
      out.push({
        tab, from: srcIsThem ? src.name : "you", point: p.name, marker: MARKER_LABEL[end], aspect: "conjunct", orb: orb0, orbText: fmtOrb(orb0),
        generational: GENERATIONAL.has(p.name), approximate: !src.timeKnown || !dst.timeKnown,
        text: `${whose} sits on ${target}${orb0 < 0.5 ? ", almost exactly" : ""}: ${srcIsThem ? FLAVOR[p.name] ?? "this point" : MINE[p.name] ?? "this point"} meets ${srcIsThem ? MEANS[end] : MEANS_THEIRS[end]}.`,
      });
    }
  }
  return out;
}

const axisOf = (n: string) => (["North Node", "South Node"].includes(n) ? "nodes" : ["Vertex", "Anti-Vertex"].includes(n) ? "vertex" : n);

export interface DestinyView { mine: DestinyRow[]; theirs: DestinyRow[]; vertexNeedsTime: { mine: boolean; theirs: boolean }; matchCount: number }

/** Destiny Connections for a pair. "mine" = their points on my markers; "theirs" = my points on their markers.
 *  Ranked by closeness within each tab; a contact seen from both sides is flagged and counted once. */
export function destinyConnections(me: Person, them: Person): DestinyView {
  const a = chartOf(me), b = chartOf(them);
  const mineRaw = contacts(b, a, true), theirsRaw = contacts(a, b, false);
  const key = (theirPoint: string, myPoint: string) => `${axisOf(theirPoint)}|${axisOf(myPoint)}`;
  const mineKeys = new Set(mineRaw.map(r => key(r.point, r.marker))); // their point → my marker
  const theirsKeys = new Set(theirsRaw.map(r => key(r.marker, r.point))); // my point → their marker, as (their, mine)
  const mine = mineRaw.map(r => ({ ...r, mutual: theirsKeys.has(key(r.point, r.marker)) })).sort((x, y) => x.orb - y.orb);
  const theirs = theirsRaw.map(r => ({ ...r, mutual: mineKeys.has(key(r.marker, r.point)) })).sort((x, y) => x.orb - y.orb);
  return { mine, theirs, vertexNeedsTime: { mine: !a.timeKnown, theirs: !b.timeKnown }, matchCount: new Set([...mineKeys, ...theirsKeys]).size };
}

// ---------- Short synastry: one connection, and "Do we get along?" ----------
const MAJOR = [
  { name: "conjunct", angle: 0 }, { name: "sextile", angle: 60 }, { name: "square", angle: 90 }, { name: "trine", angle: 120 }, { name: "opposite", angle: 180 },
] as const;
const PERSONAL = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Ascendant"];
const KEY: Record<string, string> = {
  Sun: "core self", Moon: "feelings", Mercury: "mind and words", Venus: "affection", Mars: "drive", Jupiter: "generosity", Saturn: "commitment",
  Uranus: "need for freedom", Neptune: "dreams", Pluto: "intensity", Ascendant: "first impression", Midheaven: "ambitions", "North Node": "direction",
};
const TONE: Record<string, string> = {
  conjunct: "blend into one strong signal", sextile: "nudge each other in a good direction", trine: "flow without trying",
  square: "rub, and push you both to adjust", opposite: "pull from opposite sides, like a mirror",
};
export interface Contact { you: string; them: string; aspect: string; orb: number; orbText: string; line: string }

function aspectsBetween(me: Person, them: Person, maxOrb: number): Contact[] {
  const a = chartOf(me), b = chartOf(them);
  const out: Contact[] = [];
  for (const p of a.variants[0]) for (const q of b.variants[0]) {
    if (!PERSONAL.includes(p.name) && !PERSONAL.includes(q.name)) continue;
    if (p.name === "North Node" || q.name === "North Node") continue;
    for (const asp of MAJOR) {
      let ok = true, orb0 = 0;
      const n = Math.max(a.variants.length, b.variants.length);
      for (let i = 0; i < n && ok; i++) {
        const pl = at(a, Math.min(i, a.variants.length - 1), p.name), ql = at(b, Math.min(i, b.variants.length - 1), q.name);
        if (pl == null || ql == null) { ok = false; break; }
        const orb = Math.abs(angDist(pl, ql) - asp.angle);
        if (orb > maxOrb) ok = false; else if (i === 0) orb0 = orb;
      }
      if (!ok) continue;
      out.push({ you: p.name, them: q.name, aspect: asp.name, orb: orb0, orbText: fmtOrb(orb0),
        line: `Your ${KEY[p.name] ?? p.name} and their ${KEY[q.name] ?? q.name} ${TONE[asp.name]}.` });
    }
  }
  return out.sort((x, y) => x.orb - y.orb);
}

/** First Connection · Free: the single tightest real contact between the two charts */
export function firstConnection(me: Person, them: Person): Contact | null {
  return aspectsBetween(me, them, 3)[0] ?? null;
}

const EASY = new Set(["trine", "sextile"]), HARD = new Set(["square", "opposite"]);
const SOFT = new Set(["Venus", "Jupiter", "Sun", "Moon"]), TOUGH = new Set(["Mars", "Saturn", "Pluto", "Uranus"]);

/** "Do we get along?": where you click, where you clash, and what stands out, from the actual contacts */
export function getAlong(me: Person, them: Person) {
  const all = aspectsBetween(me, them, 4);
  const easy = (c: Contact) => EASY.has(c.aspect) || (c.aspect === "conjunct" && (SOFT.has(c.you) || SOFT.has(c.them)) && !TOUGH.has(c.you) && !TOUGH.has(c.them));
  const hard = (c: Contact) => HARD.has(c.aspect) || (c.aspect === "conjunct" && (TOUGH.has(c.you) || TOUGH.has(c.them)));
  const click = all.filter(easy).slice(0, 2), clash = all.filter(hard).slice(0, 2);
  const destiny = destinyConnections(me, them);
  const top = destiny.mine[0] ?? destiny.theirs[0];
  const standout = top ? { title: `${top.from === "you" ? "Your" : `${them.name}'s`} ${top.point} on ${top.from === "you" ? `${them.name}'s` : "your"} ${top.marker}`, orbText: top.orbText, line: top.text }
    : all[0] ? { title: `Your ${all[0].you} ${all[0].aspect} their ${all[0].them}`, orbText: all[0].orbText, line: all[0].line } : null;
  return { click, clash, standout, approximate: !me.birth.time || !them.birth.time };
}

export const signOfLon = signOf;
export const norm = norm360;
export type { NatalChart };
