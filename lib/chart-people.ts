// My Charts by person: every saved Synastry grouped under the other person's stable id (a saved chart or a friend's
// account), with the viewer's own pin / hide choices. Pure database reads and writes: no AI generation.
import { supabaseAdmin } from "./supabase";
import { displayTitle } from "./reading-status";
import { typeLabel } from "./relationship";

export type PersonKey = `person:${string}` | `friend:${string}`;
/** mode is the connection's label, e.g. "Friends Synastry" or "Romantic Synastry" (old saves keep their labels) */
export interface Comparison { id: string; title: string; mode: string; delivered: string; notes: number; href?: string }
export interface PersonGroup { key: PersonKey; name: string; kind: "saved" | "friend"; pinned: boolean; pinnedAt: string | null; hidden: boolean; comparisons: Comparison[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const parseKey = (k: unknown): { kind: "person" | "friend"; id: string } | null => {
  const m = typeof k === "string" ? k.match(/^(person|friend):(.+)$/) : null;
  return m && UUID.test(m[2]) ? { kind: m[1] as "person" | "friend", id: m[2].toLowerCase() } : null;
};
const modeOf = (rel: string | null | undefined): string => typeLabel(rel ?? undefined);

/** Order: pinned first (most recently pinned on top), then everyone else by their latest comparison. Hidden people go
 *  to their own list. Two people with the same name are separate because the key is their id. */
export function arrange(groups: PersonGroup[]) {
  const latest = (g: PersonGroup) => g.comparisons.reduce((m, c) => (c.delivered > m ? c.delivered : m), "");
  const visible = groups.filter(g => !g.hidden);
  return {
    pinned: visible.filter(g => g.pinned).sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? "") || a.key.localeCompare(b.key)),
    others: visible.filter(g => !g.pinned).sort((a, b) => latest(b).localeCompare(latest(a)) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key)),
    hidden: groups.filter(g => g.hidden).sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key)),
  };
}

/** Everyone this viewer has a saved Synastry with, or has saved as a chart, with their comparisons */
export async function peopleFor(userId: string, readings: { id: string; kind: string; title: string | null; person_id?: string | null; friend_id?: string | null; relationship?: string | null; delivered_at?: string | null; created_at: string }[]) {
  const db = supabaseAdmin();
  const syn = readings.filter(r => r.kind === "synastry" && r.delivered_at && (r.person_id || r.friend_id));
  const personIds = [...new Set(syn.map(r => r.person_id).filter(Boolean))] as string[];
  const friendIds = [...new Set(syn.map(r => r.friend_id).filter(Boolean))] as string[];
  const [{ data: people }, { data: saved }, { data: friends }, prefsRes, notesRes] = await Promise.all([
    personIds.length ? db.from("people").select("id,name,relationship").eq("user_id", userId).in("id", personIds) : Promise.resolve({ data: [] as any[] }),
    db.from("people").select("id,name,relationship").eq("user_id", userId).eq("purchased", false),
    friendIds.length ? db.from("profiles").select("id,name").in("id", friendIds) : Promise.resolve({ data: [] as any[] }),
    db.from("chart_prefs").select("person_key,pinned,pinned_at,hidden").eq("user_id", userId),
    syn.length ? db.from("synastry_notes").select("reading_id").eq("user_id", userId).in("reading_id", syn.map(r => r.id)) : Promise.resolve({ data: [] as any[], error: null }),
  ]);
  const prefs = new Map((prefsRes.data ?? []).map((p: any) => [p.person_key, p]));
  const noteCount = new Map<string, number>();
  for (const n of (notesRes as any).data ?? []) noteCount.set(n.reading_id, (noteCount.get(n.reading_id) ?? 0) + 1);
  const groups = new Map<PersonKey, PersonGroup>();
  const ensure = (key: PersonKey, name: string, kind: "saved" | "friend") => {
    if (!groups.has(key)) { const p: any = prefs.get(key); groups.set(key, { key, name: name || "Someone", kind, pinned: !!p?.pinned, pinnedAt: p?.pinned_at ?? null, hidden: !!p?.hidden, comparisons: [] }); }
    return groups.get(key)!;
  };
  for (const p of saved ?? []) ensure(`person:${p.id}`, p.name, "saved");
  for (const r of syn) {
    const person = r.person_id ? [...(people ?? []), ...(saved ?? [])].find(p => p.id === r.person_id) : null;
    const g = r.friend_id ? ensure(`friend:${r.friend_id}`, friends?.find(f => f.id === r.friend_id)?.name ?? "Your friend", "friend")
      : ensure(`person:${r.person_id}`, person?.name ?? "Someone", "saved");
    g.comparisons.push({ id: r.id, title: displayTitle(r as any), mode: modeOf(r.friend_id ? r.relationship : person?.relationship ?? r.relationship), delivered: r.delivered_at!, notes: noteCount.get(r.id) ?? 0 });
  }
  // A saved free First Connection is a comparison under the person it was with; it reopens on its own page
  const { data: reveals } = await db.from("first_reveals").select("result,person_id,created_at").eq("user_id", userId);
  for (const f of reveals ?? []) {
    const person = f.person_id ? (saved ?? []).find(p => p.id === f.person_id) : null;
    if (!person) continue;
    const res: any = f.result ?? {};
    const g = ensure(`person:${person.id}`, person.name, "saved");
    g.comparisons.push({ id: `reveal-${person.id}`, title: `${res.you ?? "You"} & ${res.them ?? person.name}`, mode: modeOf(res.relationship ?? person.relationship), delivered: f.created_at, notes: 0, href: "/reveal" });
  }
  for (const g of groups.values()) g.comparisons.sort((a, b) => b.delivered.localeCompare(a.delivered));
  return { groups: [...groups.values()], prefsAvailable: !prefsRes.error };
}

/** Pin, unpin, hide or restore one person, for this viewer only. The key must be someone this viewer has saved or compared with. */
export async function setPref(userId: string, key: unknown, action: unknown) {
  const k = parseKey(key);
  if (!k || !["pin", "unpin", "hide", "restore"].includes(String(action))) return { status: 400, error: "That didn't work." };
  const db = supabaseAdmin();
  const owns = k.kind === "person"
    ? (await db.from("people").select("id").eq("id", k.id).eq("user_id", userId).maybeSingle()).data
    : (await db.from("readings").select("id").eq("user_id", userId).eq("friend_id", k.id).limit(1).maybeSingle()).data;
  if (!owns) return { status: 404, error: "We couldn't find that person in your charts." };
  const now = new Date().toISOString();
  const patch = action === "pin" ? { pinned: true, pinned_at: now, hidden: false } : action === "unpin" ? { pinned: false, pinned_at: null }
    : action === "hide" ? { hidden: true, pinned: false, pinned_at: null } : { hidden: false };
  const { error } = await db.from("chart_prefs").upsert({ user_id: userId, person_key: `${k.kind}:${k.id}`, ...patch, updated_at: now }, { onConflict: "user_id,person_key" });
  return error ? { status: 503, error: "Pinning and hiding aren't switched on yet." } : { status: 200, ok: true };
}
