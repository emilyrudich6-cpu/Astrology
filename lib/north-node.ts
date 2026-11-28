// North Node Connections: which friends' natal planets touch the VIEWER's natal North Node.
// Directional: each person's list is built from their own North Node. Only conjunctions, trines and sextiles count;
// oppositions (the South Node side) are left out. One set of orbs and weights for everyone.
import { natalChart, BirthData, NatalChart } from "./engine/natal";
import { angDist, signOf } from "./engine/core";

const ASPECTS = [
  { name: "conjunction", angle: 0, orb: 6, weight: 1 },
  { name: "trine", angle: 120, orb: 5, weight: 0.75 },
  { name: "sextile", angle: 60, orb: 4, weight: 0.55 },
] as const;
// Personal and social planets weigh more than the slow generational ones that a whole age group shares
const PLANET_WEIGHT: Record<string, number> = {
  Sun: 1, Moon: 1, Venus: 1, Mars: 1, Jupiter: 1, Mercury: 0.9, Saturn: 0.9, Uranus: 0.55, Neptune: 0.55, Pluto: 0.55,
};
const TITLE: Record<string, string> = {
  Sun: "The friend who helps you shine on purpose",
  Moon: "The friend who makes your next chapter feel safe",
  Mercury: "The friend who talks you into your future",
  Venus: "The friend who makes growing feel easy",
  Mars: "The friend who gets you to take the leap",
  Jupiter: "The friend who opens the next door",
  Saturn: "The friend who helps you build it for real",
  Uranus: "The friend who shakes you awake",
  Neptune: "The friend who helps you trust the dream",
  Pluto: "The friend who brings out your power",
};
const VERB: Record<string, string> = { conjunction: "sits right on", trine: "flows easily with", sextile: "opens a door to" };

export interface NodeContact { planet: string; aspect: string; orb: number; score: number }

const northNode = (c: NatalChart) => c.points.find(p => p.name === "North Node (true)")!.lon;

/** The friend's chart as it could be across their birth day (just the one chart when the time is known) */
function variants(b: BirthData): NatalChart[] {
  if (b.time) return [natalChart(b)];
  return [natalChart(b), natalChart({ ...b, time: "00:00" }), natalChart({ ...b, time: "23:59" })];
}

/** Every supported contact from the friend's natal planets to the viewer's North Node, strongest first.
 *  Without a birth time, a contact counts only if it holds all day (so a fast Moon never fakes a match). */
export function nodeContacts(viewer: NatalChart, friend: BirthData): NodeContact[] {
  const nn = northNode(viewer);
  const charts = variants(friend);
  const out: NodeContact[] = [];
  for (const p of charts[0].planets) {
    for (const a of ASPECTS) {
      const orbs = charts.map(c => Math.abs(angDist(c.planets.find(x => x.name === p.name)!.lon, nn) - a.angle));
      if (orbs.some(o => o > a.orb)) continue;
      const orb = orbs[0];
      out.push({ planet: p.name, aspect: a.name, orb, score: a.weight * (PLANET_WEIGHT[p.name] ?? 0.5) * (1 - orb / a.orb) });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}

export interface NodeCard { friendId: string; name: string; title: string; sentence: string; score: number }

/** Cards for the viewer's friends, ordered by the strongest connection to the viewer's own North Node.
 *  The sentence names the connection without the friend's degrees, houses or birth details. */
export function northNodeCards(viewerBirth: BirthData, friends: { id: string; name: string; birth: BirthData }[]): NodeCard[] {
  const viewer = natalChart(viewerBirth);
  const nnSign = signOf(northNode(viewer));
  const cards: NodeCard[] = [];
  for (const f of friends) {
    const best = nodeContacts(viewer, f.birth)[0];
    if (!best) continue;
    const close = best.orb < 1 ? ", almost exactly" : best.orb < 2.5 ? ", closely" : "";
    cards.push({
      friendId: f.id, name: f.name, score: best.score, title: TITLE[best.planet] ?? "The friend who points you forward",
      sentence: `${f.name}'s ${best.planet} ${VERB[best.aspect]} your North Node in ${nnSign}${close}.`,
    });
  }
  return cards.sort((x, y) => y.score - x.score);
}
