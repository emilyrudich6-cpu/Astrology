// The Synastry Reading: house overlays both ways, aspects ranked by orb with a
// one-word tag, shared natal retrogrades and the next key dates for both people.
import { DateTime } from "luxon";
import { natalChart, BirthData, NatalChart } from "./engine/natal";
import { fmtDeg, houseOf, signOf, angDist, norm360 } from "./engine/core";
import { synastry, timelinesTogether, skyEvents, natalTargets } from "./engine/transits";
import { progressedStations, upcomingRetrogrades, fmtOrb, ordinal } from "./engine/extras";
import { writeJSON, str, strArr, obj, arr } from "./ai-json";
import { BRAND } from "./config";
import { isRomanticLens, toneFor } from "./relationship";
import { type NatalContext, contextLabel, CONTEXT_VERSION } from "./natal-context";
import { nodeContactFromRow, nodeLabel, nodeFallbackText, type NodeContact } from "./nodes";
import { rankContacts, highlights, privateFacts, checkWhy, fallbackWhy, type ContactRow, type Emphasis } from "./synastry-emphasis";

/** Each side's natal context, when that person's permissions allow it (resolved on the server; null = not used) */
export interface SynastryContexts { a: NatalContext | null; b: NatalContext | null }

const DAY = 86400000;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const pr = (s: string) => s.replace(/'/g, "′");
const fmtDay = (iso: string | Date) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const OUTER = ["Uranus", "Neptune", "Pluto"];
const PERSONAL = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Ascendant"];
const ASP: Record<string, string> = { conjunction: "conjunct", opposition: "opposite", square: "square", trine: "trine", sextile: "sextile", quincunx: "quincunx" };
const label = (n: string) => (n === "Ascendant" ? "Rising" : n);

export const TAGS = ["SWEET", "HEAT", "GLUE", "INTENSE", "ELECTRIC", "FOGGY", "FRICTION"] as const;

export const SUBTITLE: Record<string, string> = {
  platonic: "a platonic synastry: whose planets land in whose houses",
  romantic: "a romantic synastry: whose planets land in whose houses",
  partner: "a love synastry: whose planets land in whose houses",
  crush: "a crush synastry: whose planets land in whose houses",
  ex: "a synastry of what you shared: whose planets land in whose houses",
  friend: "a friendship synastry: whose planets land in whose houses",
  friends: "a friendship synastry: whose planets land in whose houses",
  family: "a family synastry: whose planets land in whose houses",
  business: "a business synastry: whose planets land in whose houses",
  "business partner": "a business synastry: whose planets land in whose houses",
  coworker: "a working synastry: whose planets land in whose houses",
};

function bornLine(b: BirthData) {
  const day = DateTime.fromISO(b.date).toFormat("LLL d, yyyy");
  if (!b.time) return `${day} · time unknown${b.place ? ` · ${b.place.split(",")[0]}` : ""}`;
  const t = DateTime.fromISO(`${b.date}T${b.time}`, { zone: b.timezone }).toFormat("h:mm a");
  return `${day} · ${t}${b.place ? ` · ${b.place.split(",")[0]}` : ""}`;
}

export const LIMITED_NOTE = "We used the birth details you had. Adding a birth time unlocks a more detailed comparison.";
const NOT_SHOWN = "not shown without a birth time";

function profile(c: NatalChart, b: BirthData, privateBirth = false, signsOnly = false) {
  const P = Object.fromEntries(c.planets.map(p => [p.name, p]));
  const at = (n: string) => !P[n] ? NOT_SHOWN : signsOnly ? P[n].sign : pr(`${P[n].position}${P[n].house ? ` (${ordinal(P[n].house)}${n === "Sun" || n === "Moon" ? " house" : ""})` : ""}`);
  const retro = c.planets.filter(p => p.retrograde).map(p => p.name);
  return {
    name: c.name, born: privateBirth ? "Kept private" : bornLine(b),
    sun: at("Sun"), moon: at("Moon"),
    rising: c.angles ? (signsOnly ? signOf(c.angles[0].lon) : pr(c.angles[0].position)) : NOT_SHOWN,
    venus: at("Venus"), mars: at("Mars"),
    bornWith: retro.length ? `${listJoin(retro)} retrograde` : "No planets retrograde",
  };
}
const listJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function overlay(from: NatalChart, into: NatalChart, prefix: string) {
  if (!into.houseCusps) return null;
  const cusps = into.houseCusps.map(h => h.lon);
  const pts = [
    ...from.planets.map(p => ({ name: p.name as string, lon: p.lon })),
    { name: "North Node", lon: from.points[0].lon },
    ...(from.angles ? [{ name: "Rising", lon: from.angles[0].lon }] : []),
  ];
  return pts.map((p, i) => ({ id: `${prefix}${i + 1}`, planet: p.name, where: `${signOf(p.lon)} · ${into.name}'s ${ordinal(houseOf(p.lon, cusps))}` }));
}

// Unknown birth time: the chart is worked out at both ends of the birth date (00:00 and 23:59 local), and only
// placements, aspects and house overlays that are the same all day are kept. No Rising, no houses for that person.
const ends = (b: BirthData) => [natalChart({ ...b, time: "00:00" }), natalChart({ ...b, time: "23:59" })].map(c => ({ ...c, angles: null, houseCusps: null })) as NatalChart[];
function steady(c: NatalChart, variants: NatalChart[]): NatalChart {
  const keep = c.planets.filter(p => variants.every(v => { const q = v.planets.find(x => x.name === p.name); return q && signOf(q.lon) === signOf(p.lon); }));
  return { ...c, planets: keep };
}
const onlyNames = (c: NatalChart, names: Set<string>) => ({ ...c, planets: c.planets.filter(p => names.has(p.name)) });

function aspectRows(a: NatalChart, b: NatalChart) {
  return synastry(a, b).aspects
    .map(x => ({ pa: x[a.name] as string, pb: x[b.name] as string, aspect: x.aspect, orb: x.orb, major: x.major }))
    .filter(x => x.major && x.orb <= 4.5)
    // Keep contacts that involve someone's personal planets or Rising; outer-planet and Node/MC-only links only when nearly exact
    .filter(x => PERSONAL.includes(x.pa) || PERSONAL.includes(x.pb) || x.orb <= 1)
    .filter(x => !(OUTER.includes(x.pa) && OUTER.includes(x.pb)) || x.orb <= 1)
    .filter(x => !(x.pa === "Midheaven" || x.pb === "Midheaven") || x.orb <= 1);
}

function steadyOverlay(from: NatalChart, fromVars: NatalChart[], into: NatalChart, intoVars: NatalChart[], prefix: string) {
  const rows = overlay(from, into, prefix);
  if (!rows || (fromVars.length === 1 && intoVars.length === 1)) return rows;
  const same = rows.filter(r => fromVars.every(f => intoVars.every(i => overlay(f, i, prefix)?.some(o => o.planet === r.planet && o.where === r.where))));
  return same.map((r, i) => ({ ...r, id: `${prefix}${i + 1}` }));
}

export function synastryCalc(me: BirthData, them: BirthData, relationship: string, now: Date, opts: { privateB?: boolean; privateChart?: boolean; contexts?: SynastryContexts } = {}) {
  let a = natalChart(me), b = natalChart(them);
  // Each side as it could be across the birth day (just the one chart when the time is known)
  let aVars = [a], bVars = [b];
  if (!a.birth.timeKnown) { const e = ends(me); a = steady(a, e); aVars = e.map(v => onlyNames(v, new Set(a.planets.map(p => p.name)))); }
  if (!b.birth.timeKnown) { const e = ends(them); b = steady(b, e); bVars = e.map(v => onlyNames(v, new Set(b.planets.map(p => p.name)))); }
  const limited = !a.birth.timeKnown || !b.birth.timeKnown;
  const key = (x: { pa: string; pb: string; aspect: string }) => `${x.pa}|${x.pb}|${x.aspect}`;
  const holdsAllDay = (x: { pa: string; pb: string; aspect: string }) =>
    !limited || aVars.every(av => bVars.every(bv => aspectRows(av, bv).some(y => key(y) === key(x))));
  const kept = aspectRows(a, b)
    .filter(holdsAllDay)
    .slice(0, limited ? 10 : 16);
  const aspects = kept
    .map((x, i) => {
      // Node rows: who owns the planet and who owns the Node, with a conjunction/opposition read as one nodal-axis
      // contact named by its conjoined end. The engine's aspect and orb are kept as they are.
      const node: NodeContact | null = nodeContactFromRow(x);
      return {
        id: `s${i + 1}`,
        aspect: node ? nodeLabel(node, a.name, b.name, label, ASP)
          : x.pa === x.pb && ["Moon", "Ascendant", "Sun", "Venus", "Mars"].includes(x.pa)
          ? `${label(x.pa)} ${ASP[x.aspect]} ${label(x.pb)}`
          : `${a.name}'s ${label(x.pa)} ${ASP[x.aspect]} ${b.name}'s ${label(x.pb)}`,
        orb: fmtOrb(x.orb),
        ...(node ? { node } : {}),
      };
    });

  // Natal retrogrades and when they turn by progression
  const retroOf = (c: NatalChart) => progressedStations(c).filter(s => s.retrogradeAtBirth && s.turns === "direct" && ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(s.planet))
    .map(s => ({ planet: s.planet, natal: pr(s.natal), turnsDirectAge: Math.floor(s.age), turnsDirectYear: s.date.slice(0, 4) }));

  // Key dates over the next 13 months
  const end = addDays(now, 395);
  const ta = natalTargets(a), tb = natalTargets(b);
  const near = (lon: number, ts: { name: string; lon: number }[], orb = 2.5) =>
    ts.filter(t => angDist(t.lon, lon) <= orb).map(t => `${t.name} (${fmtOrb(angDist(t.lon, lon))})`);
  const candidates: { id: string; date: string; sort: string; sky: string; touches: Record<string, string[]> }[] = [];
  const skyA = skyEvents(a, now, end);
  for (const s of skyA.stations.filter(s => ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(s.planet))) {
    const lon = parseLon(s.position);
    const hitA = near(lon, ta), hitB = near(lon, tb);
    if (hitA.length || hitB.length)
      candidates.push({ id: "", date: fmtDay(s.date), sort: s.date, sky: pr(`${s.planet} ${s.station} at ${s.position}`), touches: { [a.name]: hitA, [b.name]: hitB } });
  }
  const retros = upcomingRetrogrades(a, now, 13).filter(r => ["Mercury", "Venus", "Mars"].includes(r.planet));
  for (const r of retros) {
    const from = parseLon(r.from), to = parseLon(r.to), span = norm360(from - to);
    const crossed = (ts: { name: string; lon: number }[]) => ts.filter(t => norm360(from - t.lon) <= span + 0.5).map(t => t.name);
    candidates.push({
      id: "", date: fmtRange(r.start, r.end, now), sort: r.start < now.toISOString() ? now.toISOString() : r.start,
      sky: pr(`${r.planet} retrograde, ${r.from} → ${r.to}`), touches: { [a.name]: crossed(ta), [b.name]: crossed(tb) },
    });
  }
  for (const l of skyA.lunations.filter(l => l.eclipse)) {
    const lon = parseLon(l.position);
    const hitA = near(lon, ta, 3), hitB = near(lon, tb, 3);
    if (hitA.length || hitB.length)
      candidates.push({ id: "", date: fmtDay(l.date), sort: l.date, sky: pr(`${cap(l.eclipse!)} at ${l.position}`), touches: { [a.name]: hitA, [b.name]: hitB } });
  }
  const together = timelinesTogether(a, b, now, end);
  for (const t of together.bondTriggers.sort((x, y) => y.weight - x.weight).slice(0, 6))
    candidates.push({ id: "", date: fmtDay(t.date), sort: t.date, sky: t.transit, touches: { activates: [t.activates] } });
  // Merge triggers that are the same sky event, and drop events that touch neither chart
  const merged: typeof candidates = [];
  for (const c of candidates) {
    const same = merged.find(m => m.date === c.date && m.sky === c.sky);
    if (same) same.touches.activates = [...(same.touches.activates ?? []), ...(c.touches.activates ?? [])];
    else if (Object.values(c.touches).some(v => v.length)) merged.push(c);
  }
  candidates.length = 0; candidates.push(...merged);
  candidates.sort((x, y) => x.sort.localeCompare(y.sort)).forEach((c, i) => (c.id = `k${i + 1}`));

  // Emphasis: the same rows, ordered by what the two natal charts point to. Ids, aspects and orbs are untouched.
  const ctxA = opts.contexts?.a ?? null;
  const ctxB = opts.contexts?.b ? (opts.privateChart || opts.privateB ? privateFacts(opts.contexts.b) : opts.contexts.b) : null;
  const contactRows: ContactRow[] = kept.map((x, i) => ({ id: `s${i + 1}`, pa: x.pa, pb: x.pb, aspect: x.aspect, orb: x.orb }));
  const ranked = ctxA || ctxB ? rankContacts(contactRows, ctxA, ctxB) : null;
  const top = ranked ? highlights(ranked, contactRows) : [];
  const emphasis = ranked && top.length ? {
    v: CONTEXT_VERSION,
    // Said exactly as accurately as each source allows: "Deep Dive" only with a matching completed Deep Dive behind it
    used: [ctxA, ctxB].filter(Boolean).map(c => contextLabel(c!)),
    order: ranked.map(e => e.id),
    highlights: top.map(e => { const r = contactRows.find(x => x.id === e.id)!; return { id: e.id, pa: r.pa, pb: r.pb, boost: e.boost, evidence: e.evidence }; }),
    refs: { a: ctxA ? { ref: ctxA.ref, inputs: ctxA.inputs, source: ctxA.source } : null, b: ctxB ? { ref: ctxB.ref, inputs: ctxB.inputs, source: ctxB.source } : null },
  } : null;

  return {
    charts: { a, b },
    header: {
      relationship, subtitle: SUBTITLE[relationship] ?? SUBTITLE.partner,
      a: profile(a, me), b: profile(b, them, opts.privateB, opts.privateChart),
      limited,
      note: (limited ? [LIMITED_NOTE] : [])
        .concat(b.birth.timeKnown && !opts.privateB ? [`${b.name}'s Rising and house cusps depend on the ${bornLine(them).split(" · ")[1]} birth time; a few minutes either way could shift placements near a cusp.`] : []),
      prepared: fmtDay(now),
    },
    // A friend's chart stays private: only the viewer's own wheel is drawn
    wheels: (opts.privateChart ? [a] : [a, b]).map(c => ({
      planets: c.planets.map(p => ({ name: p.name, lon: p.lon, retrograde: p.retrograde })),
      cusps: c.houseCusps?.map(h => h.lon) ?? null, asc: c.angles?.[0].lon ?? null,
    })),
    aInB: steadyOverlay(a, aVars, b, bVars, "x"), bInA: steadyOverlay(b, bVars, a, aVars, "y"),
    aspects,
    emphasis,
    retro: { [a.name]: retroOf(a), [b.name]: retroOf(b) },
    keyDates: candidates.map(({ sort, ...c }) => c),
  };
}
function fmtRange(a: string, b: string, now?: Date) {
  const A1 = new Date(a), B1 = new Date(b);
  if (now && A1 < now) return `Now – ${fmtDay(B1)}`;
  const same = A1.getUTCFullYear() === B1.getUTCFullYear();
  return `${A1.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(same ? {} : { year: "numeric" }), timeZone: "UTC" })} – ${fmtDay(B1)}`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
function parseLon(pos: string) {
  const m = pos.match(/(\d+)°(\d+)'\s+(\w+)/);
  if (!m) return 0;
  const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  return SIGNS.indexOf(m[3]) * 30 + Number(m[1]) + Number(m[2]) / 60;
}

const SYSTEM = `You write synastry readings for ${BRAND.name}, an astrology service. They are for entertainment and self-reflection.

DATA RULE: every position, house, aspect, orb and date must come from the JSON data. Never estimate a position, never invent a date, never add an aspect that isn't listed.

VOICE: warm, specific, honest and a little playful, like a friend who really knows astrology. Write about both people by name. Explain jargon in a few plain words. Plain text, no Markdown; **double asterisks** sparingly for a key phrase. Never mention software, data, JSON or AI. Be honest about friction without being alarming.

BOUNDARIES: you can't know the other person's feelings or choices; describe tendencies, never certainties. No medical, legal, financial or psychological advice. Never predict death, illness, pregnancy or disasters, and never promise outcomes. Rituals are simple and safe.`;

const overlayRow = { id: str("the row id"), meaning: str("what it means, 1-2 sentences"), feel: str("how it feels to the house owner, 2-4 words") };
const schema = obj({
  vibe: strArr("'The vibe in one breath': two paragraphs. The first sums up the strongest themes; the second names 'the cosmic catch', the main challenge"),
  top5: arr({ id: str("aspect row id"), line: str("one short line on why it matters") }, "The top 5 signatures for this relationship type, chosen from the aspect rows"),
  aInB: arr(overlayRow, "One entry per row of A's planets in B's houses (empty array if there are none)"),
  bInA: arr(overlayRow, "One entry per row of B's planets in A's houses (empty array if there are none)"),
  aspects: arr({ id: str("aspect row id"), tag: { type: "string", enum: [...TAGS] }, text: str("2 sentences") }, "One entry per aspect row"),
  retroTitle: str("a section title if either person was born with a planet retrograde (e.g. 'Both born with Mercury retrograde'), else empty string"),
  retroText: str("one or two paragraphs on the natal retrogrades and when they turn direct by progression, else empty string"),
  keyDates: arr({ id: str("candidate id"), forBoth: str("what it means for the two of them, 1-2 sentences") }, "The 3-5 most relevant upcoming dates, chosen from the candidates, in date order"),
  bottomLine: str("'The bottom line': one paragraph"),
  ritual: obj({ title: str("short ritual name with its date"), text: str("one paragraph tied to the earliest chosen key date") }),
});
// Only when the table has a contact with the nodal axis (a planet conjunct someone's North or South Node)
const nodeField = arr({ id: str("aspect row id of a nodal-axis contact"), pattern: str("South Node: the familiar pattern it can bring into focus. North Node: the growth theme it points to. One sentence"),
  works: str("one constructive way to work with it, one sentence"), hard: str("one possible difficulty, one sentence") }, "One entry per row in nodeRows, in the same order");
// Only when natal context is in use: one line per highlighted contact on why it stands out for these two people
const standoutField = arr({ id: str("highlight row id, from emphasis.highlights"), why: str("1-2 sentences: why this contact matters for these two people, using only the evidence facts given for that row") },
  "'Why these connections stand out': one entry per row in emphasis.highlights, in the same order");

export interface SynastryText {
  vibe: string[]; top5: { id: string; line: string }[];
  aInB: { id: string; meaning: string; feel: string }[]; bInA: { id: string; meaning: string; feel: string }[];
  aspects: { id: string; tag: string; text: string }[]; retroTitle: string; retroText: string;
  keyDates: { id: string; forBoth: string }[]; bottomLine: string; ritual: { title: string; text: string };
  /** Present only when the table has nodal-axis contacts */
  nodeNotes?: { id: string; pattern: string; works: string; hard: string }[];
  /** Present only in a report written with natal context */
  standout?: { id: string; why: string }[];
}
export interface SynastryDoc { v: "synastry1"; calc: Omit<ReturnType<typeof synastryCalc>, "charts">; text: SynastryText; /** which natal context it was written with */ ctxKey?: string }

export async function synastryDocReading(me: BirthData, them: BirthData, relationship: string, now = new Date(), opts: { privateB?: boolean; privateChart?: boolean; contexts?: SynastryContexts; ctxKey?: string } = {}) {
  const calc = synastryCalc(me, them, relationship, now, opts);
  const { charts, ...shown } = calc;
  const { a, b } = charts;
  const limited = shown.header.limited;
  // With an unknown birth time the Big Three summary could include a Moon or Rising that isn't certain, so it's left out
  const brief = (c: NatalChart) => ({ ...(c.birth.timeKnown ? { bigThree: c.bigThree } : { birthTimeUnknown: true }), planets: c.planets.map(p => ({ name: p.name, position: p.position, house: p.house, retrograde: p.retrograde })), angles: c.angles?.map(x => ({ name: x.name, position: x.position })), warnings: c.warnings });
  const emph = shown.emphasis;
  const lens = isRomanticLens(relationship)
    ? " For a romantic lens, frame emphasis around attraction, emotional pace, communication and day-to-day compatibility."
    : " For a platonic lens, frame emphasis around trust, ease, how you talk and how you show up for each other.";
  const emphTask = emph ? ` Natal context is included as "emphasis": its "order" ranks the existing aspect rows by what each person's own chart points to, and "highlights" lists the rows with the verified natal facts behind them. Lead top5 with that order. In "standout", explain each highlighted row using only its evidence facts and the row's own aspect and orb; never add a position, degree, house, angle or date that isn't in the data. Treat it as possibility, not certainty.${lens}` : "";
  const nodeRows = shown.aspects.filter(r => r.node?.conjoined).map(r => ({ id: r.id, contact: r.aspect, orb: r.orb, conjoined: r.node!.conjoined }));
  const nodeTask = nodeRows.length ? ` Some rows are contacts with the nodal axis ("nodeRows"). Never call a North or South Node contact good or bad, lucky or karmic doom. For a South Node row, "pattern" names the familiar pattern it can bring into focus; for a North Node row, a complementary growth theme. Give one constructive way ("works") and one possible difficulty ("hard"). Say "can", never "will".` : "";
  const text = await writeJSON<SynastryText>(SYSTEM,
    `Write the synastry reading for ${a.name} (the member) and ${b.name}. Relationship: ${relationship}. ${toneFor(relationship)} Use wording and examples that fit this relationship throughout. "aInB" rows are ${a.name}'s planets in ${b.name}'s houses ('feel' is how it feels to ${b.name}); "bInA" rows are ${b.name}'s planets in ${a.name}'s houses ('feel' is how it feels to ${a.name}). Today is ${shown.header.prepared}.${opts.privateChart ? ` Keep ${b.name}'s chart private: never state ${b.name}'s degrees, houses, birth date, birth time or birthplace. Name signs and the connections between the two charts only.` : ""}${limited ? " One birth time is unknown, so this is a shorter comparison: keep every text brief, use only the placements and rows given, and never mention a Rising sign, houses or any planet that isn't listed for that person." : ""}${emphTask}${nodeTask}`,
    { relationship, [a.name]: brief(a), [b.name]: brief(b), aInB: shown.aInB, bInA: shown.bInA, aspectRows: shown.aspects,
      natalRetrogrades: shown.retro, keyDateCandidates: shown.keyDates, ...(emph ? { emphasis: { order: emph.order, highlights: emph.highlights.map(h => ({ id: h.id, facts: h.evidence.map(e => e.text) })) } } : {}), ...(nodeRows.length ? { nodeRows } : {}) },
    withFields(schema, { ...(emph ? { standout: standoutField } : {}), ...(nodeRows.length ? { nodeNotes: nodeField } : {}) }), limited ? 6000 : 9500,
    { aInB: shown.aInB?.map(r => r.id) ?? [], bInA: shown.bInA?.map(r => r.id) ?? [], aspects: shown.aspects.map(r => r.id),
      top5: (emph ? emph.order : shown.aspects.map(r => r.id)).slice(0, 5), keyDates: shown.keyDates.slice(0, 4).map(k => k.id),
      ...(emph ? { standout: emph.highlights.map(h => h.id) } : {}), ...(nodeRows.length ? { nodeNotes: nodeRows.map(r => r.id) } : {}) });
  text.nodeNotes = nodeRows.length ? verifiedNodeNotes(shown, text.nodeNotes) : undefined;
  if (!text.nodeNotes) delete text.nodeNotes;
  if (emph) text.standout = verifiedStandout(shown, text.standout);
  else delete text.standout;
  const doc: SynastryDoc = { v: "synastry1", calc: shown, text, ...(opts.ctxKey ? { ctxKey: opts.ctxKey } : {}) };
  return { kind: "synastry" as const, title: `${a.name} + ${b.name}`, body: JSON.stringify(doc) };
}

/** Keep "Why these connections stand out" honest: one entry per highlight, in ranked order, and any written line that
 *  names an angle or a degree the calculation doesn't support is replaced with the verified facts themselves. */
export function verifiedStandout(shown: Omit<ReturnType<typeof synastryCalc>, "charts">, written: { id: string; why: string }[] | undefined) {
  const emph = shown.emphasis;
  if (!emph) return undefined;
  return emph.highlights.map(h => {
    const row = shown.aspects.find(a => a.id === h.id)!;
    const raw: ContactRow = { id: h.id, pa: h.pa, pb: h.pb, aspect: "", orb: 0 };
    const w = written?.find(x => x.id === h.id)?.why ?? "";
    return { id: h.id, why: checkWhy(w, raw, row.orb, h.evidence) ? w : fallbackWhy(h.evidence, row.aspect) };
  });
}

const withFields = (base: any, extra: Record<string, any>) =>
  Object.keys(extra).length ? { ...base, properties: { ...base.properties, ...extra }, required: [...base.required, ...Object.keys(extra)] } : base;

const SCORE_WORDS = /\b(good|bad|lucky|unlucky|doomed|karmic debt|toxic|fated|destined|soulmate|red flag)\b/i;
const PLANET_PHRASE: Record<string, string> = { Sun: "identity", Moon: "feelings and comfort", Mercury: "how you talk", Venus: "affection", Mars: "drive and conflict",
  Jupiter: "generosity", Saturn: "commitment and limits", Uranus: "freedom and change", Neptune: "ideals", Pluto: "intensity", Ascendant: "first impressions", Midheaven: "direction in life" };
/** One note per nodal-axis row, in table order; anything that scores the contact or is missing falls back to plain wording */
export function verifiedNodeNotes(shown: Omit<ReturnType<typeof synastryCalc>, "charts">, written: { id: string; pattern: string; works: string; hard: string }[] | undefined) {
  const romantic = isRomanticLens(shown.header.relationship);
  return shown.aspects.filter(r => r.node?.conjoined).map(r => {
    const w = written?.find(x => x.id === r.id);
    const okText = w && [w.pattern, w.works, w.hard].every(t => t?.trim() && !SCORE_WORDS.test(t) && !/\bwill\b/i.test(t));
    if (okText) return { id: r.id, pattern: w!.pattern, works: w!.works, hard: w!.hard };
    const [pattern, works, hard] = nodeFallbackText(r.node!, PLANET_PHRASE[r.node!.planet] ?? r.node!.planet, romantic).split(/(?<=\.) /);
    return { id: r.id, pattern, works, hard };
  });
}
