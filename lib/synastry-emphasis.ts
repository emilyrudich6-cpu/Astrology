// Which already-calculated Synastry contacts carry extra weight for these two people, and why.
// Input: the contact rows the Synastry engine produced (same ids, aspects and orbs as the report table) plus each
// person's natal context. Output: an order of emphasis with its evidence. Nothing here recalculates or edits a contact.
import type { NatalContext } from "./natal-context";

export interface ContactRow { id: string; pa: string; pb: string; aspect: string; orb: number }
export interface Evidence { side: "a" | "b" | "both"; key: string; text: string }
export interface Emphasis { id: string; orb: number; boost: number; score: number; evidence: Evidence[] }

/** Modest, fixed boosts in degrees of orb: enough to lift a ruler contact a few places, never enough to invent one.
 *  A slow outer planet as chart ruler (Pluto for Scorpio, Uranus for Aquarius, Neptune for Pisces) counts half, and a
 *  contact between two outer planets gets no boost at all: those are generational, shared by everyone born that year. */
export const BOOST = { ruler: 1.5, outerRuler: 0.75, angular: 0.5, echo: 0.5, cap: 3 };
const OUTER = ["Uranus", "Neptune", "Pluto"];

const AXIS: Record<string, string> = { Ascendant: "ASC", Descendant: "ASC", Midheaven: "MC", IC: "MC" };

function sideEvidence(ctx: NatalContext | null, planet: string, side: "a" | "b"): { boost: number; ev: Evidence[] } {
  if (!ctx) return { boost: 0, ev: [] };
  let boost = 0;
  const ev: Evidence[] = [];
  const ruler = ctx.rulers.find(r => r.planet === planet);
  if (ruler) {
    boost += OUTER.includes(planet) ? BOOST.outerRuler : BOOST.ruler;
    ev.push({ side, key: `ruler:${planet}`, text: ctx.facts.find(f => f.key === `ruler:${planet}`)?.text ?? `${planet} is ${ctx.name}'s chart ruler` });
  }
  // The contact lands on one of this person's angles itself, or uses a planet sitting on an angle
  if (ctx.timeKnown && (planet === "Ascendant" || planet === "Midheaven")) {
    boost += BOOST.angular;
    ev.push({ side, key: `angle:${planet}`, text: `It touches ${ctx.name}'s ${planet === "Ascendant" ? "Rising (Ascendant)" : "Midheaven"}` });
  } else {
    const ang = ctx.angular.find(a => a.planet === planet);
    if (ang) {
      boost += BOOST.angular;
      ev.push({ side, key: `angle:${planet}:${ang.angle}`, text: ctx.facts.find(f => f.key === `angle:${planet}:${ang.angle}`)?.text ?? `${planet} sits on ${ctx.name}'s ${ang.angle}` });
    }
  }
  return { boost, ev };
}

/** A natal pattern echoed by the contact: the same two planets already talk to each other inside one person's chart */
function echoEvidence(ctxA: NatalContext | null, ctxB: NatalContext | null, pa: string, pb: string): Evidence[] {
  const out: Evidence[] = [];
  for (const [ctx, side] of [[ctxA, "a"], [ctxB, "b"]] as const) {
    const hit = ctx?.close.find(x => (x.a === pa && x.b === pb) || (x.a === pb && x.b === pa));
    if (hit && pa !== pb) out.push({ side, key: `natal:${hit.id}`, text: ctx!.facts.find(f => f.key === `natal:${hit.id}`)?.text ?? `${ctx!.name} was born with ${pa} and ${pb} in aspect` });
  }
  return out;
}

/** Rank every contact (existing order: tightest orb first), lift the ones the natal charts point to, then sort
 *  deterministically: lower score first, then tighter orb, then id. */
export function rankContacts(rows: ContactRow[], ctxA: NatalContext | null, ctxB: NatalContext | null): Emphasis[] {
  return rows.map(r => {
    const a = sideEvidence(ctxA, r.pa, "a"), b = sideEvidence(ctxB, r.pb, "b");
    const echo = echoEvidence(ctxA, ctxB, r.pa, r.pb);
    if (OUTER.includes(r.pa) && OUTER.includes(r.pb)) return { id: r.id, orb: r.orb, boost: 0, score: r.orb, evidence: [] };
    const boost = Math.min(BOOST.cap, a.boost + b.boost + (echo.length ? BOOST.echo : 0));
    return { id: r.id, orb: r.orb, boost, score: Math.round((r.orb - boost) * 1000) / 1000, evidence: [...a.ev, ...b.ev, ...echo] };
  }).sort((x, y) => x.score - y.score || x.orb - y.orb || x.id.localeCompare(y.id, "en", { numeric: true }));
}

/** The highlights: the top contacts with natal evidence, one per planet-and-angle axis so both ends of an axis
 *  (Ascendant/Descendant, Midheaven/IC) don't tell the same story twice. */
export function highlights(ranked: Emphasis[], rows: ContactRow[], n = 5): Emphasis[] {
  const seen = new Set<string>();
  const out: Emphasis[] = [];
  for (const e of ranked) {
    if (!e.boost) continue;
    const r = rows.find(x => x.id === e.id)!;
    const axisKey = AXIS[r.pa] ? `a:${AXIS[r.pa]}:${r.pb}` : AXIS[r.pb] ? `b:${AXIS[r.pb]}:${r.pa}` : `id:${r.id}`;
    if (seen.has(axisKey)) continue;
    seen.add(axisKey);
    out.push(e);
    if (out.length >= n) break;
  }
  return out;
}

/** A friend's private chart: keep the meaning, drop degrees, orbs and house numbers from that side's facts */
export function privateFacts(ctx: NatalContext): NatalContext {
  const strip = (t: string) => t.replace(/,? ?\(?orb [^)]*\)?/g, "").replace(/, \d+°\d*′? away/g, "").replace(/\s+\)/g, ")").trim();
  return {
    ...ctx,
    angular: ctx.angular.map(a => ({ ...a, orb: 0 })),
    close: ctx.close.map(x => ({ ...x, orb: 0 })),
    focus: ctx.focus.filter(f => f.kind === "sign"),
    facts: ctx.facts.filter(f => !f.key.startsWith("focus:house")).map(f => ({ ...f, text: strip(f.text) })),
  };
}

/** Narrative guard: a "why it stands out" line may only name an angle the row or its evidence really involves,
 *  and may only quote degrees that appear in the calculated row or its facts. Anything else falls back to the facts. */
export function checkWhy(text: string, row: ContactRow, rowOrbText: string, ev: Evidence[]): boolean {
  if (!text?.trim()) return false;
  const evText = ev.map(e => e.text).join(" ");
  const involves = (re: RegExp) => re.test(row.pa) || re.test(row.pb) || re.test(evText);
  if (/\b(Rising|Ascendant)\b/i.test(text) && !involves(/Ascendant|Rising/)) return false;
  if (/\b(Midheaven|MC)\b/.test(text) && !involves(/Midheaven/)) return false;
  if (/\b(Descendant|IC)\b/.test(text) && !involves(/Descendant|\bIC\b/)) return false;
  const allowed = new Set([rowOrbText, ...(evText.match(/\d+°\d*′?/g) ?? [])].map(s => s.replace(/\s/g, "")));
  const quoted = text.match(/\d+°\d*′?/g) ?? [];
  return quoted.every(q => allowed.has(q.replace(/\s/g, "")));
}

/** Plain, verified explanation used when the written one is missing or fails the guard */
export function fallbackWhy(ev: Evidence[], aspectLabel: string): string {
  const facts = ev.map(e => e.text.replace(/\.$/, ""));
  return `${facts.join("; ")}. That gives ${aspectLabel} extra weight between you two.`;
}
