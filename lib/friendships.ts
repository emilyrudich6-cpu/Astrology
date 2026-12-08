// Friends on Vertex Point: two accounts linked by an accepted invite, each with their own birth details.
// Each person separately (and reversibly) allows each friend to compare charts, and (later release) to see their Today card.
// Every check here runs on the server, including when an old link to a reading or card is opened.
import { createHash } from "crypto";
import { supabaseAdmin } from "./supabase";
import { birthFromRow } from "./pipeline";
import { getInviteCode } from "./referrals";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://vertexpoint.talk";
export const friendInviteLink = (code: string) => `${SITE}/friends/join/${code}`;
export { getInviteCode };

/** Paid plans that include friend synastry and North Node Connections */
// Everything is free now: every account gets friends, chart comparisons without a friend's birth details, shared aspects,
// Fate Markers and Friend Weather. Kept as a function so the existing checks stay in one place.
export const isSubscriber = (_tier?: string | null) => true;

const ordered = (x: string, y: string) => (x < y ? { user_a: x, user_b: y } : { user_a: y, user_b: x });

export async function areFriends(x: string, y: string): Promise<boolean> {
  if (x === y) return false;
  const { data } = await supabaseAdmin().from("friendships").select("id").match(ordered(x, y)).maybeSingle();
  return !!data;
}

/** Has `owner` allowed `friend` to compare charts with them (or share Today)? */
async function allowed(owner: string, friend: string, what: "compare_allowed" | "share_today"): Promise<boolean> {
  const { data } = await supabaseAdmin().from("friend_settings").select(what).eq("owner_id", owner).eq("friend_id", friend).maybeSingle();
  return !!(data as any)?.[what];
}

export interface FriendRow {
  id: string; name: string; hasChart: boolean;
  iAllowCompare: boolean; theyAllowCompare: boolean; iShareToday: boolean; theyShareToday: boolean;
}

/** The viewer's accepted friends with both directions of each permission. Never includes birth details. */
export async function listFriends(userId: string): Promise<FriendRow[]> {
  const db = supabaseAdmin();
  const { data: links } = await db.from("friendships").select("user_a,user_b,created_at").or(`user_a.eq.${userId},user_b.eq.${userId}`).order("created_at");
  const ids = (links ?? []).map(l => (l.user_a === userId ? l.user_b : l.user_a));
  if (!ids.length) return [];
  const [{ data: profiles }, { data: mine }, { data: theirs }] = await Promise.all([
    db.from("profiles").select("id,name,birth_date").in("id", ids),
    db.from("friend_settings").select("friend_id,compare_allowed,share_today").eq("owner_id", userId).in("friend_id", ids),
    db.from("friend_settings").select("owner_id,compare_allowed,share_today").eq("friend_id", userId).in("owner_id", ids),
  ]);
  return ids.map(id => {
    const p = profiles?.find(x => x.id === id), m = mine?.find(x => x.friend_id === id), t = theirs?.find(x => x.owner_id === id);
    return {
      id, name: p?.name || "Your friend", hasChart: !!p?.birth_date,
      iAllowCompare: !!m?.compare_allowed, theyAllowCompare: !!t?.compare_allowed,
      iShareToday: !!m?.share_today, theyShareToday: !!t?.share_today,
    };
  });
}

/** Accept an invite: creates the friendship (once). Chart access is a separate choice each person makes later. */
export async function acceptInvite(userId: string, code: string): Promise<{ ok: true; friendId: string } | { ok: false; error: string }> {
  if (!/^[A-Z2-9]{6,12}$/i.test(code)) return { ok: false, error: "That invite link isn't valid." };
  const db = supabaseAdmin();
  const { data: inviter } = await db.from("profiles").select("id").eq("invite_code", code.toUpperCase()).maybeSingle();
  if (!inviter) return { ok: false, error: "That invite link isn't valid anymore." };
  if (inviter.id === userId) return { ok: false, error: "That's your own invite link. Share it with a friend." };
  await db.from("friendships").upsert(ordered(userId, inviter.id), { onConflict: "user_a,user_b", ignoreDuplicates: true });
  await db.from("friend_settings").upsert([
    { owner_id: userId, friend_id: inviter.id }, { owner_id: inviter.id, friend_id: userId },
  ], { onConflict: "owner_id,friend_id", ignoreDuplicates: true });
  return { ok: true, friendId: inviter.id };
}

/** Change what the viewer allows one friend to do. Takes effect immediately for every page and old link. */
export async function updateSettings(owner: string, friend: string, patch: { compare_allowed?: boolean; share_today?: boolean; natal_context_allowed?: boolean }) {
  if (!(await areFriends(owner, friend))) return false;
  const clean: Record<string, boolean> = {};
  if (typeof patch.compare_allowed === "boolean") clean.compare_allowed = patch.compare_allowed;
  if (typeof patch.share_today === "boolean") clean.share_today = patch.share_today;
  // Separate opt-in (supabase/011): may this friend's Synastry with me use my natal chart context?
  if (typeof patch.natal_context_allowed === "boolean") clean.natal_context_allowed = patch.natal_context_allowed;
  const { error } = await supabaseAdmin().from("friend_settings").upsert({ owner_id: owner, friend_id: friend, ...clean, updated_at: new Date().toISOString() }, { onConflict: "owner_id,friend_id" });
  return !error;
}

/** End a friendship: both directions of every permission go with it, so readings with each other close too */
export async function endFriendship(x: string, y: string) {
  const db = supabaseAdmin();
  await db.from("friendships").delete().match(ordered(x, y));
  await db.from("friend_settings").delete().or(`and(owner_id.eq.${x},friend_id.eq.${y}),and(owner_id.eq.${y},friend_id.eq.${x})`);
}

export type CompareAccess = { ok: true; viewer: any; friend: any } | { ok: false; reason: "not_friends" | "no_permission" | "not_subscribed" | "no_chart" };

/** The one access check for friend comparisons: friendship, the friend's permission and both charts, plus the viewer's
 *  plan for the membership features (short Synastry, Destiny Connections, Friend Weather). A purchased Full Synastry
 *  doesn't need the plan. Used when starting, while writing, and every time a reading or card is opened. */
export async function compareAccess(viewerId: string, friendId: string, opts: { membership?: boolean } = {}): Promise<CompareAccess> {
  if (!(await areFriends(viewerId, friendId))) return { ok: false, reason: "not_friends" };
  if (!(await allowed(friendId, viewerId, "compare_allowed"))) return { ok: false, reason: "no_permission" };
  const db = supabaseAdmin();
  const [{ data: viewer }, { data: friend }] = await Promise.all([
    db.from("profiles").select("*").eq("id", viewerId).maybeSingle(),
    db.from("profiles").select("*").eq("id", friendId).maybeSingle(),
  ]);
  if (opts.membership && !isSubscriber(viewer?.tier)) return { ok: false, reason: "not_subscribed" };
  if (!viewer?.birth_date || !friend?.birth_date) return { ok: false, reason: "no_chart" };
  return { ok: true, viewer, friend };
}

export const CLOSED_REASON: Record<Exclude<CompareAccess, { ok: true }>["reason"], string> = {
  not_friends: "You're no longer friends on Vertex Point, so this reading is closed.",
  no_permission: "Your friend has turned off chart comparison, so this reading is closed for now.",
  not_subscribed: "Synastry with friends is part of Vertex Point Monthly. Rejoin to open this reading again.",
  no_chart: "One of you hasn't saved birth details yet.",
};

/** One Full Synastry per pair: the same two charts (in this order) always give the same key */
export function pairKey(a: any, b: any) {
  const f = (p: any) => [p.birth_date, p.birth_time ?? "", Number(p.latitude).toFixed(4), Number(p.longitude).toFixed(4), p.timezone].join("|");
  return createHash("sha256").update(`${f(a)}#${f(b)}`).digest("hex").slice(0, 40);
}

/** For the reading pipeline: the friend's chart, only if access still holds at the moment it's written */
export async function friendBirthForReading(viewerId: string, friendId: string) {
  const access = await compareAccess(viewerId, friendId);
  if (!access.ok) throw new Error(`Friend reading closed: ${access.reason}`);
  return birthFromRow(access.friend);
}

/** Later release (FEATURE_FRIEND_TODAY): may `viewer` see `owner`'s Today card? */
export async function canSeeTodayOf(viewerId: string, ownerId: string) {
  return (await areFriends(viewerId, ownerId)) && (await allowed(ownerId, viewerId, "share_today"));
}

/** Later release: a "You two today" note needs both to share Today and both to allow chart comparison */
export async function pairTodayAllowed(x: string, y: string) {
  if (!(await areFriends(x, y))) return false;
  const checks = await Promise.all([allowed(x, y, "share_today"), allowed(y, x, "share_today"), allowed(x, y, "compare_allowed"), allowed(y, x, "compare_allowed")]);
  return checks.every(Boolean);
}
