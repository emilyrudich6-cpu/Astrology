// Shared fixed stars on a saved Full Synastry, worked out on the server each time it's opened, so older reports
// get it too (no second purchase) and permissions apply as they stand now. Nothing here is stored or shared.
import { supabaseAdmin } from "./supabase";
import { birthFromRow } from "./pipeline";
import { natalChart, type BirthData } from "./engine/natal";
import { angDist } from "./engine/core";
import { compareAccess } from "./friendships";
import { natalContextAllowed } from "./natal-context-server";
import { sharedStars, type SharedStarGroup } from "./fixed-stars";
import { isRomanticLens } from "./relationship";

export interface StarOverlay { groups: SharedStarGroup[]; nameA: string; nameB: string; romantic: boolean; privateB: boolean }

/** The report's saved wheel still matches these birth details (so the overlay describes the same charts) */
function wheelMatches(wheel: { planets: { name: string; lon: number }[] } | undefined, b: BirthData) {
  if (!wheel?.planets?.length) return false;
  const fresh = Object.fromEntries(natalChart(b).planets.map(p => [p.name, p.lon]));
  return wheel.planets.every(p => fresh[p.name] != null && angDist(fresh[p.name], p.lon) < 0.01);
}

// Romantic lens = dating and crush only. The old pattern matched "partner", so business partners read as romantic.
export const isRomantic = (rel: string | undefined) => isRomanticLens(rel);

export function overlayFromBirths(a: BirthData, b: BirthData, relationship: string, privateB: boolean): StarOverlay {
  return { groups: sharedStars(a, b), nameA: a.name, nameB: b.name, romantic: isRomantic(relationship), privateB };
}

/** For the report's author only. A friend on Vertex Point: only with comparison access and their natal-context opt-in
 *  (the same opt-in Synastry uses), and their side's orbs stay hidden like the rest of their private chart. */
export async function starOverlayFor(r: { user_id: string; friend_id?: string | null; person_id?: string | null }, doc: any, viewerId: string): Promise<StarOverlay | null> {
  if (r.user_id !== viewerId || doc?.v !== "synastry1") return null;
  const db = supabaseAdmin();
  const { data: me } = await db.from("profiles").select("*").eq("id", viewerId).maybeSingle();
  if (!me?.birth_date) return null;
  const A = birthFromRow(me);
  if (!wheelMatches(doc.calc?.wheels?.[0], A)) return null; // birth details changed since this report was written
  const rel = doc.calc?.header?.relationship ?? "platonic";
  if (r.friend_id) {
    const access = await compareAccess(viewerId, r.friend_id);
    if (!access.ok || !(await natalContextAllowed(r.friend_id, viewerId))) return null;
    return overlayFromBirths({ ...A, name: doc.calc.header.a.name }, { ...birthFromRow(access.friend), name: doc.calc.header.b.name }, rel, true);
  }
  const { data: person } = await db.from("people").select("*").eq("id", r.person_id).maybeSingle();
  if (!person) return null;
  const B = birthFromRow(person);
  if (doc.calc?.wheels?.[1] && !wheelMatches(doc.calc.wheels[1], B)) return null;
  return overlayFromBirths({ ...A, name: doc.calc.header.a.name }, { ...B, name: doc.calc.header.b.name }, rel, false);
}
