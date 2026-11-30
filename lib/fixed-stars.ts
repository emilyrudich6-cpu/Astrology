// Fixed stars for people and pairs. Server-side only, from verified natal positions and the versioned catalog.
// Each chart's stars are precessed to its own birth date. Unknown birth time: no angles, and a planet's star contact is
// kept only if it holds across the whole birth day (the engine's reliability rule for the Moon and fast planets).
import { natalChart, type BirthData, type NatalChart, round } from "./engine/natal";
import { angDist, norm360, fmtDeg } from "./engine/core";
import { fmtOrb } from "./engine/extras";
import { findAspects } from "./engine/natal";
import { STARS, STAR_CATALOG_VERSION, PRECESSION_ARCSEC_PER_YEAR } from "./engine/stars";

export const NATAL_STAR_ORB = 1.5;   // the Deep Dive's existing rule
export const SHARED_STAR_ORB = 1;    // shared stars: within 1° in each chart
const EPS = 1e-9;
const DAY = 86400000;

export interface StarContact { starId: string; star: string; point: string; kind: "planet" | "angle" | "node"; orbDeg: number; orb: string; starPosition: string; flavour: string }

/** The chart points a star can touch. Angles only with a known birth time; the Descendant is the Ascendant's other end. */
function points(c: NatalChart, includeNode: boolean) {
  return [
    ...c.planets.map(p => ({ name: p.name as string, lon: p.lon, kind: "planet" as const })),
    ...(c.angles ? c.angles.filter(a => a.name !== "Descendant").map(a => ({ name: a.name, lon: a.lon, kind: "angle" as const })) : []),
    ...(includeNode ? [{ name: "North Node", lon: c.points[0].lon, kind: "node" as const }] : []),
  ];
}

/** Every star within `orb` of a chart point, tightest first. Uses the shortest circular distance, so 0° Aries works. */
export function starContactsForChart(c: NatalChart, orb: number, includeNode = true): StarContact[] {
  const years = (new Date(c.birth.utc).getTime() - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY);
  const shift = (PRECESSION_ARCSEC_PER_YEAR * years) / 3600;
  const out: StarContact[] = [];
  for (const s of STARS) {
    const lon = norm360(s.lon + shift);
    for (const p of points(c, includeNode)) {
      const d = angDist(lon, p.lon);
      if (d <= orb + EPS) out.push({ starId: s.id, star: s.name, point: p.name, kind: p.kind, orbDeg: round(d, 4), orb: fmtOrb(d), starPosition: fmtDeg(lon), flavour: s.flavour });
    }
  }
  return out.sort((a, b) => a.orbDeg - b.orbDeg || a.starId.localeCompare(b.starId) || a.point.localeCompare(b.point));
}

/** One person's star contacts. Unknown time: only planet contacts that hold at both ends of the birth day. */
export function natalStars(b: BirthData, orb = NATAL_STAR_ORB, includeNode = true): { contacts: StarContact[]; timeKnown: boolean; catalog: string; orbRule: string } {
  const c = natalChart(b);
  const base = { timeKnown: c.birth.timeKnown, catalog: STAR_CATALOG_VERSION, orbRule: `within ${fmtOrb(orb)}` };
  if (c.birth.timeKnown) return { contacts: starContactsForChart(c, orb, includeNode), ...base };
  const noon = starContactsForChart(c, orb, includeNode);
  const ends = [natalChart({ ...b, time: "00:00" }), natalChart({ ...b, time: "23:59" })].map(e => ({ ...e, angles: null }) as NatalChart)
    .map(e => starContactsForChart(e, orb, includeNode));
  const holds = (x: StarContact) => ends.every(list => list.some(y => y.starId === x.starId && y.point === x.point));
  return { contacts: noon.filter(holds), ...base };
}

export interface SharedStarGroup {
  key: string;
  pointA: string; pointB: string;
  stars: { id: string; name: string; orbA: string; orbB: string; orbDegA: number; orbDegB: number; flavour: string }[];
  /** The ordinary Synastry aspect between these two points, from the engine's aspect rules, if there is one */
  aspect: { type: string; orb: string } | null;
}

const ASP: Record<string, string> = { conjunction: "conjunct", opposition: "opposite", square: "square", trine: "trine", sextile: "sextile" };
const lonOf = (c: NatalChart, point: string) => point === "IC" || point === "Midheaven" || point === "Ascendant"
  ? c.angles?.find(a => a.name === point)?.lon ?? null : c.planets.find(p => p.name === point)?.lon ?? null;

/** Stars both people share: the same star (by id) within 1° of a planet or angle in each chart, each at its own
 *  birth epoch. Grouped by the pair of chart points, so two stars on one connection read as one reinforced link. */
export function sharedStars(a: BirthData, b: BirthData, orb = SHARED_STAR_ORB): SharedStarGroup[] {
  return groupShared(natalChart(a), natalChart(b), natalStars(a, orb, false).contacts, natalStars(b, orb, false).contacts);
}

/** Match two people's star contacts by star id and group them by chart-point pair (exported for fixture tests) */
export function groupShared(ca: NatalChart, cb: NatalChart, sa: StarContact[], sb: StarContact[]): SharedStarGroup[] {
  const groups = new Map<string, SharedStarGroup>();
  for (const x of sa) for (const y of sb) {
    if (x.starId !== y.starId) continue;
    const key = `${x.point}|${y.point}`;
    if (!groups.has(key)) {
      const la = lonOf(ca, x.point), lb = lonOf(cb, y.point);
      const asp = la != null && lb != null
        ? findAspects([{ name: x.point, lon: la, speed: 0 }], [{ name: y.point, lon: lb, speed: 0 }], { sameChart: false }).find(z => z.major && ASP[z.aspect])
        : undefined;
      groups.set(key, { key, pointA: x.point, pointB: y.point, stars: [], aspect: asp ? { type: asp.aspect, orb: fmtOrb(asp.orb) } : null });
    }
    groups.get(key)!.stars.push({ id: x.starId, name: x.star, orbA: x.orb, orbB: y.orb, orbDegA: x.orbDeg, orbDegB: y.orbDeg, flavour: x.flavour });
  }
  return [...groups.values()]
    .map(g => ({ ...g, stars: g.stars.sort((p, q) => Math.max(p.orbDegA, p.orbDegB) - Math.max(q.orbDegA, q.orbDegB) || p.id.localeCompare(q.id)) }))
    .sort((g, h) => Math.max(g.stars[0].orbDegA, g.stars[0].orbDegB) - Math.max(h.stars[0].orbDegA, h.stars[0].orbDegB) || g.key.localeCompare(h.key));
}

const label = (p: string) => (p === "Ascendant" ? "Rising" : p);
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

/** Plain wording for one group: the ordinary chart connection first, then what the shared star adds, in the lens */
export function sharedStarText(g: SharedStarGroup, nameA: string, nameB: string, romantic: boolean): string {
  const link = g.aspect
    ? `${nameA}'s ${label(g.pointA)} is ${ASP[g.aspect.type]} ${nameB}'s ${label(g.pointB)} (orb ${g.aspect.orb}), an ordinary chart connection in its own right.`
    : `${nameA}'s ${label(g.pointA)} and ${nameB}'s ${label(g.pointB)} don't form a major aspect, but they meet at the same star.`;
  const star = g.stars.length > 1
    ? `${g.stars.map(s => s.name).join(" and ")} sit on both points, so ${g.stars.length} stars reinforce this one connection: ${g.stars.map(s => lower(s.flavour)).join("; ")}.`
    : `${g.stars[0].name} sits on both points, adding a shared note of ${lower(g.stars[0].flavour)}.`;
  const lens = romantic ? "In a romance this can be something you recognise in each other." : "In a friendship this can be something you recognise in each other.";
  return `${link} ${star} ${lens}`;
}

const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => NUM[n] ?? String(n);
/** "Three shared stars across two chart connections" */
export function sharedStarCount(groups: SharedStarGroup[]): string {
  const stars = groups.reduce((n, g) => n + g.stars.length, 0), links = groups.length;
  const w = word(stars);
  return `${w[0].toUpperCase()}${w.slice(1)} shared star${stars === 1 ? "" : "s"} across ${word(links)} chart connection${links === 1 ? "" : "s"}`;
}
