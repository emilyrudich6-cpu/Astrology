// Node contacts in Synastry: fictional fixtures and fictional people only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/synastry-nodes.ts
import { classifyNodalConjunction, angleAndNodeContacts, nodeContactFromRow, angularDistance } from "../lib/nodes";
import { synastryCalc, synastryDocReading, verifiedNodeNotes, type SynastryDoc } from "../lib/synastry-doc";
import { synastry } from "../lib/engine/transits";
import { natalChart } from "../lib/engine/natal";
import { fmtOrb } from "../lib/engine/extras";

process.env.READINGS_DRY_RUN ||= "1";
let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
const deg = (d: number, m: number) => d + m / 60;
const near = (x: number, y: number) => Math.abs(x - y) < 1e-6;

// --- Fixture: three-degree cutoff
const CUT = 3;
const ASC = 280, DESC = 100;
const P1 = DESC + deg(0, 8);                 // 0°08′ from the Descendant
const SOUTH = P1 + deg(4, 49);               // the South Node 4°49′ away from it
const NORTH = (SOUTH + 180) % 360;
const angles = [{ name: "Ascendant", lon: ASC }, { name: "Descendant", lon: DESC }];
const r1 = angleAndNodeContacts(P1, angles, NORTH, CUT);
ok(r1.angle?.name === "Descendant" && near(r1.angle.orb, deg(0, 8)) && r1.node === null, "0°08′ from the Descendant, 4°49′ from the South Node: angle contact only");
const P2 = SOUTH - deg(1, 5);                // 1°05′ from the South Node, 3°44′ from the Descendant
const r2 = angleAndNodeContacts(P2, angles, NORTH, CUT);
ok(r2.node?.conjoinedNode === "south" && near(r2.node.orbDegrees, deg(1, 5)) && r2.angle === null, "1°05′ from the South Node: one nodal-axis contact, named South");
ok(classifyNodalConjunction(P2, NORTH, CUT)?.conjoinedNode === "south" && classifyNodalConjunction(P2, NORTH, CUT) !== null, "one result for the axis (never both a conjunction and an opposition)");

// --- Wraparound at 0° Aries
ok(classifyNodalConjunction(0.5, 359.8, CUT)?.conjoinedNode === "north" && near(classifyNodalConjunction(0.5, 359.8, CUT)!.orbDegrees, 0.7), "wraparound: 0°30′ Aries to a North Node at 29°48′ Pisces is 0°42′");
ok(classifyNodalConjunction(179.9, 0.3, CUT)?.conjoinedNode === "south" && near(classifyNodalConjunction(179.9, 0.3, CUT)!.orbDegrees, 0.4), "wraparound: South Node at 0°18′ Libra");
ok(classifyNodalConjunction(359.9, 179.7, CUT)?.conjoinedNode === "south", "wraparound: planet near 360°, South Node near 0°");
ok(near(angularDistance(359, 1), 2) && near(angularDistance(10, 350), 20), "angular distance wraps");

// --- Missing or invalid data
ok(classifyNodalConjunction(NaN, 10, CUT) === null && classifyNodalConjunction(10, Infinity, CUT) === null && classifyNodalConjunction(10, 20, -1) === null && classifyNodalConjunction(10, 20, 90) === null, "missing data or an invalid orb: no contact");
ok(angleAndNodeContacts(P1, [], NORTH, CUT).angle === null, "no birth time: no angles to contact");
ok(angleAndNodeContacts(P2, angles, null, CUT).node === null, "no Node: no Node contact");

// --- Row mapping keeps the engine's aspect and orb
const sRow = nodeContactFromRow({ pa: "North Node", pb: "Uranus", aspect: "opposition", orb: 1.08 })!;
ok(sRow.conjoined === "south" && sRow.nodeOwner === "a" && sRow.planetOwner === "b" && sRow.engineAspect === "opposition" && sRow.orb === 1.08, "engine opposition to A's North Node = B's Uranus conjunct A's South Node, same orb");
const nRow = nodeContactFromRow({ pa: "Venus", pb: "North Node", aspect: "conjunction", orb: 2 })!;
ok(nRow.conjoined === "north" && nRow.planetOwner === "a" && nRow.nodeOwner === "b", "conjunction to a North Node is named North");
const sq = nodeContactFromRow({ pa: "Mars", pb: "North Node", aspect: "square", orb: 1 })!;
ok(sq.conjoined === null && sq.engineAspect === "square", "other Node aspects stay as the engine computed them");
ok(nodeContactFromRow({ pa: "Mars", pb: "Ascendant", aspect: "opposition", orb: 0.1 }) === null, "an Ascendant/Descendant contact is never read as a Node contact");

// --- In a real (fictional) Synastry
const place = { timezone: "America/Chicago", latitude: 41.88, longitude: -87.63 };
const IVY = { name: "Ivy", date: "1991-04-10", time: "20:30", ...place }, THEO = { name: "Theo", date: "1993-03-04", time: "12:05", ...place };
const calc = synastryCalc(IVY, THEO, "romantic", new Date("2026-11-30"));
const south = calc.aspects.find(a => (a as any).node?.conjoined === "south")!;
ok(south?.aspect === "Ivy's South Node conjunct Theo's Moon", `South Node row named by its conjoined end: "${south?.aspect}"`);
const engine = synastry(natalChart(IVY), natalChart(THEO)).aspects.find(x => x.Ivy === "North Node" && x.Theo === "Moon")!;
ok(engine.aspect === "opposition" && south.orb === fmtOrb(engine.orb), `same engine aspect (opposition to the North Node) and orb (${south.orb})`);
ok(!calc.aspects.some(a => /opposite .*North Node|North Node opposite/.test(a.aspect)), "no row says 'opposite the North Node'");
ok(calc.aspects.some(a => /North Node sextile/.test(a.aspect)), "a North Node sextile is kept as a sextile");
ok(calc.aspects.filter(a => /Node/.test(a.aspect)).every(a => !/Rising|Descendant/.test(a.aspect)), "Node rows never merge with Rising/Descendant rows");

(async () => {
  for (const rel of ["romantic", "platonic"]) {
    const doc: SynastryDoc = JSON.parse((await synastryDocReading(IVY, THEO, rel, new Date("2026-11-30"))).body);
    const nn = doc.text.nodeNotes ?? [];
    ok(nn.length === doc.calc.aspects.filter(a => (a as any).node?.conjoined).length && nn.every(x => x.pattern && x.works && x.hard), `${rel}: one familiar-pattern / works / watch-for note per nodal-axis contact`);
  }
  const shown: any = { ...calc }; delete shown.charts;
  const fixed = verifiedNodeNotes(shown, [{ id: south.id, pattern: "This is a bad, karmic contact.", works: "x", hard: "y" }]);
  ok(fixed[0].pattern.startsWith("This connection can make a familiar relationship pattern") && !/bad|karmic/.test(fixed.map(f => f.pattern + f.works + f.hard).join(" ")), "a note that scores the contact good or bad is replaced");
  const plat = verifiedNodeNotes({ ...shown, header: { ...shown.header, relationship: "platonic" } }, []);
  ok(/how you two show up for each other/.test(plat[0].pattern) && /as a couple/.test(fixed[0].pattern), "fallback wording follows the Romantic or Platonic lens");
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
