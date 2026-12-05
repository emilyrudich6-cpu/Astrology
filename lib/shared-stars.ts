// Shared Fixed Star: both charts have their own natal contact with the same canonical catalog star.
// Pure: takes each person's star hits (from fixedStars in lib/engine/extras) and matches them by star id,
// so alias spellings resolve to one star. Time-dependent points are dropped when a birth time is unknown.
import { resolveStar } from "./engine/stars";

export interface StarHit { starId: string; star: string; on: string; orbDeg: number; orb: string }
export interface SharedStar {
  starId: string; name: string; flavour: string;
  mine: { on: string; orb: string; orbDeg: number };
  theirs: { on: string; orb: string; orbDeg: number };
}

// Angles need a birth time; without one they must not count as a contact
const TIME_DEPENDENT = new Set(["Ascendant", "Midheaven", "Vertex", "Anti-Vertex"]);

/** One star per id: the closest eligible contact each person has to it */
function closestByStar(hits: StarHit[], timeKnown: boolean): Map<string, StarHit> {
  const best = new Map<string, StarHit>();
  for (const h of hits) {
    if (!timeKnown && TIME_DEPENDENT.has(h.on)) continue;
    const canon = resolveStar(h.starId) ?? resolveStar(h.star);
    if (!canon) continue;
    const cur = best.get(canon.id);
    if (!cur || h.orbDeg < cur.orbDeg) best.set(canon.id, { ...h, starId: canon.id, star: canon.name });
  }
  return best;
}

/** Stars where both charts have an eligible natal contact, closest combined orb first */
export function sharedFixedStars(
  mine: { hits: StarHit[]; timeKnown: boolean },
  theirs: { hits: StarHit[]; timeKnown: boolean },
): SharedStar[] {
  const a = closestByStar(mine.hits, mine.timeKnown), b = closestByStar(theirs.hits, theirs.timeKnown);
  const out: SharedStar[] = [];
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y) continue;
    const star = resolveStar(id)!;
    out.push({
      starId: id, name: star.name, flavour: star.flavour,
      mine: { on: x.on, orb: x.orb, orbDeg: x.orbDeg }, theirs: { on: y.on, orb: y.orb, orbDeg: y.orbDeg },
    });
  }
  return out.sort((p, q) => (p.mine.orbDeg + p.theirs.orbDeg) - (q.mine.orbDeg + q.theirs.orbDeg) || p.name.localeCompare(q.name));
}
