// Server side of natal context in Synastry: which profiles may lend their natal context to a comparison, and
// whether a matching completed Deep Dive stands behind it. Everything is resolved on the server, per reading,
// and rechecked every time a report is written, refreshed or shown.
import { createHash } from "crypto";
import { supabaseAdmin } from "./supabase";
import { birthFromRow } from "./pipeline";
import { natalContext, deepDiveMatches, CONTEXT_VERSION, type NatalContext } from "./natal-context";
import { synastryDocReading, type SynastryContexts } from "./synastry-doc";
import { compareAccess } from "./friendships";
import { isEmily } from "./emily";

/** Has `owner` let `viewer` use owner's natal context in their Synastry? Separate from compare_allowed, off by
 *  default (supabase/011). If the column isn't there yet, the answer is no. */
export async function natalContextAllowed(owner: string, viewer: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("friend_settings").select("natal_context_allowed").eq("owner_id", owner).eq("friend_id", viewer).maybeSingle();
  if (error) return false;
  return !!(data as any)?.natal_context_allowed;
}

/** "deepdive" only when this account has a delivered, structured Deep Dive calculated from these exact inputs */
async function sourceFor(userId: string, profile: any): Promise<"deepdive" | "calculated"> {
  const { data } = await supabaseAdmin().from("readings").select("body").eq("user_id", userId).eq("kind", "fullchart")
    .not("delivered_at", "is", null).order("delivered_at", { ascending: false }).limit(3);
  return (data ?? []).some(r => deepDiveMatches(r.body, birthFromRow(profile))) ? "deepdive" : "calculated";
}

export interface ContextRow { user_id: string; friend_id?: string | null; person_id?: string | null }

/** Both sides of one Synastry reading. Side A is always the account owner (their own chart). Side B is:
 *  a friend on Vertex Point → only with compare access (checked by the caller) AND their natal-context opt-in;
 *  a saved chart the owner typed in → calculated from what the owner entered, never matched to anyone's account;
 *  Emily's preset → calculated (her details stay on the server and her chart stays private in the report). */
export async function resolveContexts(row: ContextRow, me: any, them: { kind: "friend"; profile: any } | { kind: "person"; person: any }): Promise<SynastryContexts> {
  const a = natalContext(birthFromRow(me), `self:${row.user_id}`, await sourceFor(row.user_id, me));
  let b: NatalContext | null = null;
  if (them.kind === "friend") {
    if (row.friend_id && (await natalContextAllowed(row.friend_id, row.user_id)))
      b = natalContext(birthFromRow(them.profile), `friend:${row.friend_id}`, await sourceFor(row.friend_id, them.profile));
  } else {
    b = natalContext(birthFromRow(them.person), `person:${them.person.id}`, "calculated");
  }
  return { a, b };
}

/** One key per (pair, relationship mode, chart inputs, context versions and permissions): a refresh with the same key
 *  has nothing new to add, so it's skipped. */
export function contextKey(chartKey: string | null | undefined, relationship: string, ctx: SynastryContexts) {
  const side = (c: NatalContext | null) => (c ? `${c.ref}:${c.inputs}:${c.source}` : "none");
  return createHash("sha256").update([CONTEXT_VERSION, chartKey ?? "", relationship, side(ctx.a), side(ctx.b)].join("|")).digest("hex").slice(0, 24);
}

/** Write a Synastry for an existing reading row, with whatever natal context is permitted right now.
 *  Used for a new reading and for a refresh, so both apply the same access checks and the same context rules. */
export async function writeSynastryFor(row: ContextRow & { relationship?: string | null; chart_key?: string | null }, profile: any, asOf: Date) {
  const me = birthFromRow(profile);
  if (row.friend_id) {
    // The friend's chart comes from their own profile, and only while they still allow the comparison
    const access = await compareAccess(row.user_id, row.friend_id);
    if (!access.ok) throw new Error(`Friend reading closed: ${access.reason}`);
    const rel = row.relationship ?? "friend";
    const ctx = await resolveContexts(row, profile, { kind: "friend", profile: access.friend });
    const ctxKey = contextKey(row.chart_key, rel, ctx);
    return { out: await synastryDocReading(me, birthFromRow(access.friend), rel, asOf, { privateB: true, privateChart: true, contexts: ctx, ctxKey }), ctxKey };
  }
  const { data: person } = await supabaseAdmin().from("people").select("*").eq("id", row.person_id).single();
  if (!person) throw new Error("Saved person was removed");
  const emily = isEmily(person);
  const rel = relationshipFor(row, person);
  const ctx = await resolveContexts(row, profile, { kind: "person", person });
  const ctxKey = contextKey(row.chart_key, rel, ctx);
  return { out: await synastryDocReading(me, birthFromRow(person), rel, asOf, { privateB: emily, contexts: ctx, ctxKey }), ctxKey };
}

/** The lens a reading is written in: a friend reading keeps its chosen mode; the Emily example is Platonic only */
export const relationshipFor = (row: { friend_id?: string | null; relationship?: string | null }, person?: any) =>
  row.friend_id ? row.relationship ?? "friend" : person && isEmily(person) ? "platonic" : person?.relationship ?? "platonic";

/** For the report page: may the friend-derived part of this saved Synastry still be shown, and is a refresh worth offering? */
export async function contextStatus(r: { id: string; user_id: string; friend_id?: string | null; person_id?: string | null; relationship?: string | null; chart_key?: string | null }, doc: any, profile: any) {
  let them: Parameters<typeof resolveContexts>[2] | null = null;
  if (r.friend_id) {
    const access = await compareAccess(r.user_id, r.friend_id);
    if (access.ok) them = { kind: "friend", profile: access.friend };
  } else {
    const { data: person } = await supabaseAdmin().from("people").select("*").eq("id", r.person_id).maybeSingle();
    if (person) them = { kind: "person", person };
  }
  const friendAllowed = r.friend_id ? await natalContextAllowed(r.friend_id, r.user_id) : true;
  if (!them || !profile?.birth_date) return { friendAllowed, canRefresh: false };
  const ctx = await resolveContexts(r, profile, them);
  const key = contextKey(r.chart_key, relationshipFor(r, (them as any).person), ctx);
  return { friendAllowed, canRefresh: doc?.ctxKey !== key && !!(ctx.a || ctx.b) };
}
