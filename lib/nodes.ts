// Node contacts in Synastry: who owns the planet, who owns the Node, and which end of the nodal axis was conjoined.
// A planet conjunct one Node is opposite the other by definition, so that pair is one contact with the nodal axis,
// named by the conjoined end. Longitudes come from the chart engine (tropical; the true Node, as the engine uses);
// orbs come from the engine's own aspect rules. Nothing here scores a Node contact as good or bad.
import { angDist, norm360 } from "./engine/core";

/** Same as the engine's angDist; kept under this name for the nodal helpers and their tests */
export const angularDistance = (first: number, second: number) => angDist(first, second);

/** Classify a conjunction to either end of the nodal axis. `maxOrb` is the configured conjunction orb in degrees.
 *  Returns null for missing data, an invalid orb, or no conjunction to either Node. */
export function classifyNodalConjunction(planet: number, northNode: number, maxOrb: number): { conjoinedNode: "north" | "south"; orbDegrees: number } | null {
  if (![planet, northNode, maxOrb].every(Number.isFinite) || maxOrb < 0 || maxOrb >= 90) return null;
  const northOrb = angularDistance(planet, northNode);
  const southOrb = angularDistance(planet, norm360(northNode + 180));
  if (northOrb <= maxOrb) return { conjoinedNode: "north", orbDegrees: northOrb };
  if (southOrb <= maxOrb) return { conjoinedNode: "south", orbDegrees: southOrb };
  return null;
}

export type AxisEnd = "north" | "south";
export interface NodeContact {
  planet: string;        // the planet (or point) side
  planetOwner: "a" | "b";
  nodeOwner: "a" | "b";
  /** "north"/"south" for a conjunction to that end of the axis; null for any other Node aspect (square, trine…) */
  conjoined: AxisEnd | null;
  /** The engine's own aspect, measured to the North Node (a South Node conjunction is the engine's opposition) */
  engineAspect: string;
  orb: number;
}

/** Read one engine row (A's point, aspect, B's point, orb). Conjunction or opposition to a North Node becomes one
 *  nodal-axis contact; other Node aspects stay as the engine computed them. Not a Node row → null. */
export function nodeContactFromRow(row: { pa: string; pb: string; aspect: string; orb: number }): NodeContact | null {
  const aNode = row.pa === "North Node", bNode = row.pb === "North Node";
  if (aNode === bNode) return null; // no Node, or Node to Node (the engine drops that one)
  const nodeOwner = aNode ? "a" : "b";
  const planet = aNode ? row.pb : row.pa;
  const conjoined: AxisEnd | null = row.aspect === "conjunction" ? "north" : row.aspect === "opposition" ? "south" : null;
  return { planet, planetOwner: aNode ? "b" : "a", nodeOwner, conjoined, engineAspect: row.aspect, orb: row.orb };
}

/** The row label shown in the report: the conjoined end is named, never "opposite the North Node" */
export function nodeLabel(n: NodeContact, nameA: string, nameB: string, label: (p: string) => string, asp: Record<string, string>): string {
  const who = (s: "a" | "b") => (s === "a" ? nameA : nameB);
  const node = n.conjoined === "south" ? "South Node" : "North Node";
  const verb = n.conjoined ? "conjunct" : asp[n.engineAspect] ?? n.engineAspect;
  const left = `${who(n.planetOwner)}'s ${label(n.planet)}`, right = `${who(n.nodeOwner)}'s ${node}`;
  return n.planetOwner === "a" ? `${left} ${verb} ${right}` : `${right} ${verb} ${left}`;
}

/** Contacts to the angles and to the Nodes, measured separately so a planet near both is never merged.
 *  `angles` are only the ones the chart has (none without a birth time). Used by tests and the fixture checks. */
export function angleAndNodeContacts(planet: number, angles: { name: string; lon: number }[], northNode: number | null, maxOrb: number) {
  const angle = angles.map(a => ({ name: a.name, orb: angularDistance(planet, a.lon) })).filter(a => Number.isFinite(a.orb) && a.orb <= maxOrb)
    .sort((x, y) => x.orb - y.orb)[0] ?? null;
  const node = northNode == null ? null : classifyNodalConjunction(planet, northNode, maxOrb);
  return { angle, node };
}

/** Deterministic fallback wording for a highlighted Node contact, in the chosen lens. No score, no promise. */
export function nodeFallbackText(n: NodeContact, planetPhrase: string, romantic: boolean): string {
  const space = romantic ? "between you as a couple" : "in how you two show up for each other";
  if (n.conjoined === "south")
    return `This connection can make a familiar relationship pattern around ${planetPhrase} easier to notice ${space}. It can feel freeing when both people make room for a different approach. It can feel unsettling when the change is abrupt or expectations are unclear.`;
  if (n.conjoined === "north")
    return `This connection can point toward a growth theme around ${planetPhrase} ${space}. It can feel encouraging when you try something new together. It can feel like a stretch when one of you wants to move faster than the other.`;
  return `This links ${planetPhrase} to the nodal axis ${space}: a quieter thread of what feels familiar and where you're each growing.`;
}
