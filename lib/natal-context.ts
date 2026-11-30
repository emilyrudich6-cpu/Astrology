// Natal context for Synastry: a compact, structured summary of one person's chart, built only from the calculator
// (never from report prose). Synastry uses it to explain which of its already-calculated contacts carry extra weight
// for these two people. It never changes the Synastry math: aspects, orbs, houses and overlays come from the engine.
import { createHash } from "crypto";
import { natalChart, BirthData, NatalChart } from "./engine/natal";
import { angDist, signOf } from "./engine/core";
import { fmtOrb, ordinal } from "./engine/extras";

/** Bump when the context rules change, so saved contexts and refresh keys know they're out of date */
export const CONTEXT_VERSION = 1;

export type ContextSource = "deepdive" | "calculated";
export type AngleName = "Ascendant" | "Midheaven" | "Descendant" | "IC";
export interface NatalFact { key: string; planets: string[]; text: string }
export interface NatalContext {
  v: typeof CONTEXT_VERSION;
  /** Which profile this belongs to: "self:<userId>", "friend:<userId>" or "person:<savedChartId>" */
  ref: string;
  /** Hash of the birth inputs and calculation version; a context only applies to a chart with the same key */
  inputs: string;
  /** "deepdive" only when a completed structured Deep Dive for these same inputs exists */
  source: ContextSource;
  name: string;
  timeKnown: boolean;
  ascendantSign: string | null;
  rulers: { planet: string; kind: string }[];
  angular: { planet: string; angle: AngleName; orb: number }[];
  close: { id: string; a: string; b: string; aspect: string; orb: number }[];
  focus: { kind: "sign" | "house"; where: string; planets: string[] }[];
  facts: NatalFact[];
}

/** Stable key for a chart's inputs: same birth details + same calculation version = same key */
export function inputsKey(b: BirthData): string {
  const s = [CONTEXT_VERSION, b.date, b.time ?? "", Number(b.latitude).toFixed(4), Number(b.longitude).toFixed(4), b.timezone].join("|");
  return createHash("sha256").update(s).digest("hex").slice(0, 20);
}

const ANGULAR_ORB = 5;   // a planet this close to an angle is "on the angle"
const CLOSE_ORB = 3;     // a natal aspect this tight is a defining pattern
const PERSONALISH = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Ascendant", "Midheaven"];
const ASPECT_WORD: Record<string, string> = { conjunction: "conjunct", opposition: "opposite", square: "square", trine: "trine", sextile: "sextile" };
const aspectId = (a: string, b: string, aspect: string) => [a, b].sort().join("~") + `|${aspect}`;

/** The chart as it is for every possible birth minute that day (unknown time): only what holds all day is kept */
function steadyAspects(b: BirthData, c: NatalChart) {
  if (c.birth.timeKnown) return c.aspects;
  const ends = [natalChart({ ...b, time: "00:00" }), natalChart({ ...b, time: "23:59" })];
  const ok = (x: { a: string; b: string; aspect: string }) => ends.every(e => e.aspects.some(y => aspectId(y.a, y.b, y.aspect) === aspectId(x.a, x.b, x.aspect)));
  // With no time, angles aren't known at all: drop anything involving them
  return c.aspects.filter(x => !["Ascendant", "Midheaven"].includes(x.a) && !["Ascendant", "Midheaven"].includes(x.b) && ok(x));
}

/** Build one person's natal context from their birth details. Unknown birth time stays unknown: no Ascendant,
 *  angles, houses or chart ruler, and only placements and aspects that hold across the whole birth day. */
export function natalContext(b: BirthData, ref: string, source: ContextSource = "calculated"): NatalContext {
  const c = natalChart(b);
  const timeKnown = c.birth.timeKnown;
  const P = Object.fromEntries(c.planets.map(p => [p.name, p]));
  const name = b.name || "They";

  const ascendantSign = timeKnown && c.angles ? signOf(c.angles[0].lon) : null;
  const rulers = timeKnown && c.chartRuler ? c.chartRuler.map(r => ({ planet: r.planet as string, kind: r.kind })) : [];

  const angular: NatalContext["angular"] = [];
  if (timeKnown && c.angles) for (const ang of c.angles) for (const p of ang.planetsWithin8)
    if (p.orb <= ANGULAR_ORB) angular.push({ planet: p.planet, angle: ang.name as AngleName, orb: p.orb });
  angular.sort((x, y) => x.orb - y.orb || x.planet.localeCompare(y.planet));

  const close = steadyAspects(b, c)
    .filter(x => x.major && x.orb <= CLOSE_ORB && PERSONALISH.includes(x.a) && PERSONALISH.includes(x.b) && ASPECT_WORD[x.aspect])
    .map(x => ({ id: aspectId(x.a, x.b, x.aspect), a: x.a, b: x.b, aspect: x.aspect, orb: x.orb }))
    .sort((x, y) => x.orb - y.orb || x.id.localeCompare(y.id))
    .slice(0, 8);

  const focus: NatalContext["focus"] = c.patterns
    .filter(p => p.pattern === "stellium" && p.detail && (timeKnown || !p.detail.includes("house")))
    .filter(p => timeKnown || p.planets.every(n => n !== "Moon")) // the Moon's sign can change across an unknown day
    .map(p => ({ kind: p.detail!.includes("house") ? "house" as const : "sign" as const, where: p.detail!.replace(/^in (house )?/, ""), planets: p.planets }));

  // Short verified sentences the report can lean on. Every one is computed above; none comes from prose.
  const facts: NatalFact[] = [];
  for (const r of rulers) facts.push({ key: `ruler:${r.planet}`, planets: [r.planet], text: `${r.planet} rules ${name}'s ${ascendantSign} Rising, making it ${rulers.length > 1 ? `a chart ruler (${r.kind})` : "the chart ruler"}` });
  for (const a of angular) facts.push({ key: `angle:${a.planet}:${a.angle}`, planets: [a.planet], text: `${a.planet} sits on ${name}'s ${a.angle === "Ascendant" ? "Rising (Ascendant)" : a.angle}, ${fmtOrb(a.orb)} away` });
  for (const x of close) facts.push({ key: `natal:${x.id}`, planets: [x.a, x.b], text: `${name} was born with ${x.a} ${ASPECT_WORD[x.aspect]} ${x.b} (orb ${fmtOrb(x.orb)})` });
  for (const f of focus) facts.push({ key: `focus:${f.kind}:${f.where}`, planets: f.planets, text: `${name} has a cluster of planets in ${f.kind === "house" ? `the ${ordinal(Number(f.where))} house` : f.where} (${f.planets.join(", ")})` });

  return { v: CONTEXT_VERSION, ref, inputs: inputsKey(b), source, name, timeKnown, ascendantSign, rulers, angular, close, focus, facts };
}

/** True when a saved context still matches these birth details and the current rules */
export const contextMatches = (ctx: NatalContext | null | undefined, b: BirthData) => !!ctx && ctx.v === CONTEXT_VERSION && ctx.inputs === inputsKey(b);

/** A stored Deep Dive matches the current chart when its saved, calculated positions equal a fresh calculation.
 *  Only structured numbers are compared (never the report's prose), so an edited profile can't borrow an old report. */
export function deepDiveMatches(body: string | null | undefined, b: BirthData): boolean {
  if (!body || !body.startsWith('{"v":"fullchart')) return false; // older prose reports can't be verified
  try {
    const doc = JSON.parse(body);
    const saved: { name: string; lon: number }[] = doc?.calc?.wheel?.planets ?? [];
    if (!saved.length) return false;
    const c = natalChart(b);
    const fresh = Object.fromEntries(c.planets.map(p => [p.name, p.lon]));
    const planetsOk = saved.every(p => fresh[p.name] != null && angDist(fresh[p.name], p.lon) < 0.01);
    const savedAsc = doc?.calc?.wheel?.asc ?? null, freshAsc = c.angles?.[0]?.lon ?? null;
    const ascOk = savedAsc == null && freshAsc == null || (savedAsc != null && freshAsc != null && angDist(savedAsc, freshAsc) < 0.01);
    return planetsOk && ascOk;
  } catch { return false; }
}

/** What a reader sees about one side's context, worded only as accurately as its source allows */
export const contextLabel = (ctx: NatalContext) => ctx.source === "deepdive" ? `${ctx.name}'s Deep Dive` : `${ctx.name}'s natal chart`;
