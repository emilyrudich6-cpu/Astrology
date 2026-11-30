// Natal context in Full Synastry: fictional people only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/synastry-context.ts
// Ivy (Scorpio Rising: Mars is a chart ruler) and Theo (Cancer Rising: the Moon is the chart ruler) have Ivy's Mars
// opposite Theo's Moon and a Moon–Moon sextile. Their birth details are made up for this test.
import { synastryCalc, synastryDocReading, verifiedStandout, type SynastryDoc } from "../lib/synastry-doc";
import { natalContext, deepDiveMatches, contextMatches, inputsKey } from "../lib/natal-context";
import { rankContacts, checkWhy, fallbackWhy, privateFacts, highlights, BOOST } from "../lib/synastry-emphasis";
import { natalChart, type BirthData } from "../lib/engine/natal";

process.env.READINGS_DRY_RUN ||= "1";
let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
const place = { timezone: "America/Chicago", latitude: 41.88, longitude: -87.63, place: "Chicago, IL" };
const IVY: BirthData = { name: "Ivy", date: "1991-04-10", time: "20:30", ...place };
const THEO: BirthData = { name: "Theo", date: "1993-03-15", time: "12:05", ...place };
const now = new Date("2026-11-30T18:00:00Z");
const ctxIvy = natalContext(IVY, "person:test-ivy"), ctxTheo = natalContext(THEO, "person:test-theo");

// --- 1. Natal context is calculated, attached to the right profile, and states its rulers
ok(ctxIvy.ascendantSign === "Scorpio" && ctxIvy.rulers.some(r => r.planet === "Mars"), "Ivy: Scorpio Rising, Mars is a chart ruler");
ok(ctxTheo.ascendantSign === "Cancer" && ctxTheo.rulers.map(r => r.planet).join() === "Moon", "Theo: Cancer Rising, Moon is the chart ruler");
ok(ctxIvy.ref === "person:test-ivy" && ctxTheo.ref === "person:test-theo" && ctxIvy.name === "Ivy" && ctxTheo.name === "Theo", "each context is bound to its own profile");
ok(contextMatches(ctxIvy, IVY) && !contextMatches(ctxIvy, { ...IVY, time: "20:45" }), "context matches its inputs and goes stale when the birth time changes");

// --- 2. Baseline vs enriched: identical chart math
const base = synastryCalc(IVY, THEO, "romantic", now);
const rich = synastryCalc(IVY, THEO, "romantic", now, { contexts: { a: ctxIvy, b: ctxTheo } });
const strip = (c: any) => JSON.stringify({ header: c.header, wheels: c.wheels, aInB: c.aInB, bInA: c.bInA, aspects: c.aspects, retro: c.retro, keyDates: c.keyDates,
  planets: [c.charts.a.planets, c.charts.b.planets], angles: [c.charts.a.angles, c.charts.b.angles] });
ok(strip(base) === strip(rich), "placements, aspect ids, types, orbs, houses, overlays and key dates are identical with and without context");
ok(base.emphasis === null && rich.emphasis !== null, "emphasis appears only when context is used");

const marsMoon = rich.aspects.find(a => a.aspect === "Ivy's Mars opposite Theo's Moon")!;
const moonMoon = rich.aspects.find(a => a.aspect === "Moon sextile Moon")!;
ok(marsMoon && moonMoon, `contacts present: ${marsMoon?.id} (${marsMoon?.orb}) and ${moonMoon?.id} (${moonMoon?.orb})`);
const baseRank = (id: string) => rich.aspects.findIndex(a => a.id === id);
const richRank = (id: string) => rich.emphasis!.order.indexOf(id);
ok(richRank(marsMoon.id) < baseRank(marsMoon.id), `Mars–Moon moves up: ${baseRank(marsMoon.id) + 1} by orb → ${richRank(marsMoon.id) + 1} with context`);
const mmH = rich.emphasis!.highlights.find(h => h.id === marsMoon.id);
ok(mmH && mmH.evidence.some(e => e.side === "a" && e.key === "ruler:Mars") && mmH.evidence.some(e => e.side === "b" && e.key === "ruler:Moon"), "Mars–Moon evidence: Mars rules Ivy's chart, the Moon rules Theo's");
ok(mmH && mmH.boost === BOOST.cap, `Mars–Moon boost is capped (${mmH?.boost})`);
const moH = rich.emphasis!.highlights.find(h => h.id === moonMoon.id);
ok(moH && moH.evidence.some(e => e.key === "ruler:Moon" && e.side === "b") && richRank(moonMoon.id) <= baseRank(moonMoon.id), "Moon–Moon sextile gains weight because Theo's Moon is a chart ruler");
ok(JSON.stringify(rankContacts(base.aspects.map((a, i) => ({ id: a.id, pa: "x", pb: "y", aspect: "", orb: i })), null, null).map(e => e.id)) === JSON.stringify(base.aspects.map(a => a.id)), "no context: existing order is kept");
const again = synastryCalc(IVY, THEO, "romantic", now, { contexts: { a: ctxIvy, b: ctxTheo } });
ok(JSON.stringify(again.emphasis) === JSON.stringify(rich.emphasis), "ranking is deterministic");
ok(rich.emphasis!.used.join() === "Ivy's natal chart,Theo's natal chart", "labels say natal chart (no Deep Dive behind these)");

// --- 3. One context, none, unknown time
const oneSide = synastryCalc(IVY, THEO, "romantic", now, { contexts: { a: null, b: ctxTheo } });
ok(strip(oneSide) === strip(base) && oneSide.emphasis?.used.join() === "Theo's natal chart" && oneSide.emphasis.highlights.every(h => h.evidence.every(e => e.side !== "a")), "one context: only that side's evidence, same math");
const none = synastryCalc(IVY, THEO, "romantic", now, { contexts: { a: null, b: null } });
ok(none.emphasis === null && strip(none) === strip(base), "no permitted context: the existing report");
const THEO_NOTIME: BirthData = { ...THEO, time: null };
const ctxNoTime = natalContext(THEO_NOTIME, "person:test-theo-notime");
ok(!ctxNoTime.timeKnown && ctxNoTime.ascendantSign === null && ctxNoTime.rulers.length === 0 && ctxNoTime.angular.length === 0 && ctxNoTime.focus.every(f => f.kind === "sign"), "unknown time: no Rising, ruler, angles or houses");
ok(!ctxNoTime.facts.some(f => /Rising|Ascendant|house|Midheaven/.test(f.text)), "unknown time: no Rising, angle or house claims in the facts");
const noTimeCalc = synastryCalc(IVY, THEO_NOTIME, "romantic", now, { contexts: { a: ctxIvy, b: ctxNoTime } });
ok(strip(noTimeCalc) === strip(synastryCalc(IVY, THEO_NOTIME, "romantic", now)), "unknown time: same limited math with or without context");
ok(!noTimeCalc.emphasis?.highlights.some(h => h.evidence.some(e => e.side === "b" && /ruler|angle/.test(e.key))), "unknown time: no ruler or angle evidence for the person without a time");

// --- 4. A friend's private chart: no degrees or house numbers from their side
const priv = privateFacts(ctxTheo);
ok(priv.facts.every(f => !/\d+°/.test(f.text)) && !priv.focus.some(f => f.kind === "house"), "private friend facts carry no degrees, orbs or house numbers");
const privCalc = synastryCalc(IVY, THEO, "platonic", now, { privateB: true, privateChart: true, contexts: { a: ctxIvy, b: ctxTheo } });
ok(JSON.stringify(privCalc.emphasis).indexOf("1993") < 0 && privCalc.emphasis!.highlights.every(h => h.evidence.filter(e => e.side === "b").every(e => !/\d+°/.test(e.text))), "private report: no birth details or friend degrees in the emphasis");
ok(privCalc.header.b.born === "Kept private" && privCalc.wheels.length === 1, "private report: the friend's birth line and wheel stay private");

// --- 5. Narrative guard
const row = { id: marsMoon.id, pa: "Mars", pb: "Moon", aspect: "opposition", orb: 2.39 };
ok(checkWhy(`Mars rules Ivy's Scorpio Rising and the Moon rules Theo's Cancer Rising, so this ${marsMoon.orb} opposition is central.`, row, marsMoon.orb, mmH!.evidence), "a line using only verified facts passes");
ok(!checkWhy("It sits right on Theo's Midheaven.", row, marsMoon.orb, mmH!.evidence), "an angle the calculation doesn't support is rejected");
ok(!checkWhy("Exact to 0°12′, it can't be missed.", row, marsMoon.orb, mmH!.evidence), "an invented degree is rejected");
const fb = fallbackWhy(mmH!.evidence, marsMoon.aspect);
ok(/Mars rules Ivy's Scorpio Rising/.test(fb) && /Moon rules Theo's Cancer Rising/.test(fb), `fallback explains the rulers: "${fb.slice(0, 110)}…"`);
const shown = { ...rich } as any; delete shown.charts;
const vs = verifiedStandout(shown, [{ id: marsMoon.id, why: "It hits Ivy's Midheaven at 3°00′." }]);
ok(vs?.find(x => x.id === marsMoon.id)?.why === fb, "a bad written line is replaced with the verified facts");

// --- 6. Full report, Romantic and Platonic (dry run, no AI)
(async () => {
  for (const rel of ["romantic", "platonic"]) {
    const out = await synastryDocReading(IVY, THEO, rel, now, { contexts: { a: ctxIvy, b: ctxTheo }, ctxKey: "k1" });
    const doc: SynastryDoc = JSON.parse(out.body);
    ok(doc.text.standout?.length === doc.calc.emphasis!.highlights.length && doc.ctxKey === "k1", `${rel}: report has a "Why these connections stand out" entry per highlight`);
    ok(doc.calc.header.relationship === rel && doc.calc.header.subtitle.startsWith(`a ${rel}`), `${rel}: lens carried through`);
    const plain = await synastryDocReading(IVY, THEO, rel, now);
    const pdoc: SynastryDoc = JSON.parse(plain.body);
    ok(!pdoc.text.standout && !pdoc.calc.emphasis && JSON.stringify(pdoc.calc.aspects) === JSON.stringify(doc.calc.aspects), `${rel}: baseline report renders as before with the same aspects`);
  }
  // --- 7. Deep Dive label only with a matching structured Deep Dive
  const c = natalChart(IVY);
  const fakeDeepDive = JSON.stringify({ v: "fullchart1", calc: { wheel: { planets: c.planets.map(p => ({ name: p.name, lon: p.lon })), asc: c.angles![0].lon } } });
  ok(deepDiveMatches(fakeDeepDive, IVY), "a structured Deep Dive for the same inputs matches");
  ok(!deepDiveMatches(fakeDeepDive, { ...IVY, time: "21:30" }), "stale: after a birth time change the old Deep Dive no longer matches");
  ok(!deepDiveMatches("# Ivy's Natal Chart Deep Dive\nMars at 3° Leo…", IVY), "older prose Deep Dive is never used as a source");
  ok(natalContext(IVY, "self:x", "deepdive").facts.length === ctxIvy.facts.length, "Deep Dive source changes the label only, not the facts");
  ok(inputsKey(IVY) !== inputsKey(THEO), "different people have different input keys");
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
