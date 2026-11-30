// Fixed stars and Shared fixed stars: synthetic charts at J2000 (so a star's position is its catalog longitude) and
// fictional people. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/fixed-stars.ts
import { starContactsForChart, groupShared, natalStars, sharedStars, sharedStarText, sharedStarCount, SHARED_STAR_ORB } from "../lib/fixed-stars";
import { STARS, resolveStar } from "../lib/engine/stars";
import { fixedStars } from "../lib/engine/extras";
import { natalChart, type NatalChart } from "../lib/engine/natal";
import { synastryCalc } from "../lib/synastry-doc";
import { MARA, THEO } from "../lib/example-synastry";

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
const star = (id: string) => STARS.find(s => s.id === id)!.lon;
/** A synthetic chart born at J2000.0 noon, so stars sit exactly at their catalog longitudes */
function chart(planets: Record<string, number>, angles?: Record<string, number>): NatalChart {
  return { planets: Object.entries(planets).map(([name, lon]) => ({ name, lon })), angles: angles ? Object.entries(angles).map(([name, lon]) => ({ name, lon })) : null,
    points: [{ name: "North Node (true)", lon: 999 }], birth: { utc: "2000-01-01T12:00:00.000Z", timeKnown: !!angles } } as any;
}
const shared = (ca: NatalChart, cb: NatalChart) => groupShared(ca, cb, starContactsForChart(ca, SHARED_STAR_ORB, false), starContactsForChart(cb, SHARED_STAR_ORB, false));

// --- Catalog: stable ids, alternate names, Deep Dive numbers unchanged
ok(STARS.length === 42 && new Set(STARS.map(s => s.id)).size === 42, "all 42 catalog stars kept, each with its own id");
ok(resolveStar("Gamma Virginis")?.id === "porrima" && resolveStar("Porrima")?.lon === 190.14, "Porrima is in the catalog at its J2000 longitude (190.14°), under its alias too");
// Anonymous fixture: one person's Mercury and the other's IC, both within 1° of Porrima and Vindemiatrix
{
  const a = chart({ Mercury: 190.0 }), b = chart({}, { IC: 190.05, Ascendant: 10, Midheaven: 280 });
  const g = shared(a, b);
  ok(g.length === 1 && g[0].pointA === "Mercury" && g[0].pointB === "IC" && g[0].stars.length === 2, "two stars on one Mercury–IC pair: one chart connection with two stars");
  ok(sharedStarCount(g) === "Two shared stars across one chart connection", `count wording: "${sharedStarCount(g)}"`);
  const p = shared(chart({ Mercury: 190.0 }), chart({}, { IC: 191.5, Ascendant: 10, Midheaven: 280 }));
  ok(p.length === 0, "a star more than 1° from the IC isn't shared");
}
ok(resolveStar("Rigil Kentaurus")?.id === "toliman" && resolveStar("alpha centauri")?.id === "toliman" && resolveStar("Toliman (Alpha Centauri)")?.id === "toliman", "alternate names resolve to one star (Toliman)");
ok(resolveStar("Pleiades")?.id === "alcyone" && resolveStar("Rasalhague")?.id === resolveStar("Ras Alhague")?.id && resolveStar("Nope") === null, "Pleiades → Alcyone; spelling variants match; unknown names don't");
const real = natalChart({ name: "Juniper", date: "1994-03-21", time: "06:10", timezone: "America/Los_Angeles", latitude: 45.52, longitude: -122.68 });
const dd = fixedStars(real), mine = starContactsForChart(real, 1.5, true);
ok(JSON.stringify(dd.map(h => [h.starId, h.on, h.orb])) === JSON.stringify(mine.map(h => [h.starId, h.point, h.orb])), "the Deep Dive's existing matches and the new list agree (same orbs, same rule)");

// --- 1. Shared within 1° in both charts, with an aspect between the two points
const reg = star("regulus");
let g = shared(chart({ Mercury: reg + 0.4 }), chart({ Sun: 10 }, { Ascendant: 200, Midheaven: 330, IC: reg - 0.5 }));
ok(g.length === 1 && g[0].pointA === "Mercury" && g[0].pointB === "IC" && g[0].stars[0].id === "regulus" && g[0].stars[0].orbA === "0°24′" && g[0].stars[0].orbB === "0°30′", "Regulus within 1° of A's Mercury and B's IC, each with its own exact orb");
ok(g[0].aspect?.type === "conjunction" && g[0].aspect.orb === "0°54′", "the Mercury–IC conjunction is shown with its own orb");

// --- 2. Inside for one person, just outside for the other
const sir = star("vega"); // no other catalog star within 2° of Vega
ok(shared(chart({ Moon: sir + 0.9 }), chart({ Sun: sir + 1.0003 })).length === 0, "inside 1° for one person and 1°00′01″ for the other: not shared");
// --- 3. Exact 1° boundary
g = shared(chart({ Moon: sir + 0.9 }), chart({ Sun: sir + 1 }));
ok(g.length === 1 && g[0].stars[0].orbB === "1°00′" && g[0].stars[0].id === "vega", "exactly 1°: included");

// --- 4. Across 0° Aries
const sch = star("scheat"); // 29°22′ Pisces at J2000
g = shared(chart({ Jupiter: (sch + 0.83) % 360 }), chart({ Saturn: sch - 0.77 }));
ok(g.length === 1 && g[0].stars[0].id === "scheat" && g[0].stars[0].orbA === "0°50′" && g[0].stars[0].orbB === "0°46′", "across 0° Aries: Scheat on A's Jupiter (0°12′ Aries) and B's Saturn");

// --- 5. Two stars on one chart-point pair: one reinforced connection
const pol = star("polaris"), bet = star("betelgeuse");
g = shared(chart({ Mercury: (pol + bet) / 2 }), chart({ Sun: 10 }, { Ascendant: 1, Midheaven: 268.7, IC: (pol + bet) / 2 + 0.05 }));
ok(g.length === 1 && g[0].stars.length === 2 && g[0].stars.map(s => s.id).sort().join() === "betelgeuse,polaris", "Polaris and Betelgeuse on Mercury and the IC: one group, two stars");
const txt = sharedStarText(g[0], "Ivy", "Theo", false);
ok(/^Ivy's Mercury is conjunct Theo's IC/.test(txt) && /2 stars reinforce this one connection/.test(txt) && /friendship/.test(txt), "text leads with the chart connection, then the two stars, in the Platonic lens");
ok(/romance/.test(sharedStarText(g[0], "Ivy", "Theo", true)), "Romantic lens");

// --- Count wording: three stars across two connections
const combo = [...shared(chart({ Mercury: (pol + bet) / 2 }), chart({ Sun: 10 }, { Ascendant: 1, Midheaven: 268.7, IC: (pol + bet) / 2 + 0.05 })), ...shared(chart({ Mercury: reg + 0.4 }), chart({ Sun: 10 }, { Ascendant: 200, Midheaven: 330, IC: reg - 0.5 }))];
ok(sharedStarCount(combo) === "Three shared stars across two chart connections" && sharedStarCount(combo.slice(1)) === "One shared star across one chart connection", `count wording: "${sharedStarCount(combo)}"`);

// --- 6. Unknown birth time
const noTime = natalStars({ name: "Rowan", date: "1992-08-09", time: null, timezone: "America/Denver", latitude: 39.74, longitude: -104.99 }, 1.5);
ok(!noTime.timeKnown && noTime.contacts.every(c => c.kind !== "angle"), "unknown time: no angle contacts");
const ends = ["00:00", "23:59"].map(t => natalStars({ name: "Rowan", date: "1992-08-09", time: t, timezone: "America/Denver", latitude: 39.74, longitude: -104.99 }, 1.5).contacts);
ok(noTime.contacts.every(c => ends.every(e => e.some(x => x.starId === c.starId && x.point === c.point))), "unknown time: only contacts that hold all day");

// --- 7. Base aspects and natal charts unaffected
const before = JSON.stringify([natalChart(MARA), natalChart(THEO), synastryCalc(MARA, THEO, "platonic", new Date("2026-11-30"))]);
const ex = sharedStars(MARA, THEO);
const after = JSON.stringify([natalChart(MARA), natalChart(THEO), synastryCalc(MARA, THEO, "platonic", new Date("2026-11-30"))]);
ok(before === after, "both natal charts and every Synastry aspect are unchanged by the star overlay");
console.log(`  (example pair Mara + Theo: ${ex.length} shared star group(s)${ex.length ? `: ${ex.map(x => `${x.pointA}/${x.pointB} ${x.stars.map(s => s.name).join("+")}`).join("; ")}` : ""})`);
ok(ex.every(x => x.stars.every(s => s.orbDegA <= 1 && s.orbDegB <= 1)), "every shared star is within 1° on both sides");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
