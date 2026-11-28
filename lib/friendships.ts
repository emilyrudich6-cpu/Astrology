// Friends on Vertex Point: two accounts linked by an accepted invite, each with their own birth details.
// Each person separately (and reversibly) allows each friend to compare charts, and (later release) to see their Today card.
// Every check here runs on the server, including when an old link to a reading or card is opened.
import { createHash } from "crypto";
import { after } from "next/server";
import { supabaseAdmin } from "./supabase";
import { writeNow, birthFromRow } from "./pipeline";
import { getInviteCode } from "./referrals";
import { isWho } from "./relationship";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://vertexpoint.talk";
export const friendInviteLink = (code: string) => `${SITE}/friends/join/${code}`;
export { getInviteCode };

/** Paid plans that include friend synastry and North Node Connections */
export const isSubscriber = (tier: string | null | undefined) => tier === "deep" || tier === "timeline";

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
export async function updateSettings(owner: string, friend: string, patch: { compare_allowed?: boolean; share_today?: boolean }) {
  if (!(await areFriends(owner, friend))) return false;
  const clean: Record<string, boolean> = {};
  if (typeof patch.compare_allowed === "boolean") clean.compare_allowed = patch.compare_allowed;
  if (typeof patch.share_today === "boolean") clean.share_today = patch.share_today;
  await supabaseAdmin().from("friend_settings").upsert({ owner_id: owner, friend_id: friend, ...clean, updated_at: new Date().toISOString() }, { onConflict: "owner_id,friend_id" });
  return true;
}

/** End a friendship: both directions of every permission go with it, so readings with each other close too */
export async function endFriendship(x: string, y: string) {
  const db = supabaseAdmin();
  await db.from("friendships").delete().match(ordered(x, y));
  await db.from("friend_settings").delete().or(`and(owner_id.eq.${x},friend_id.eq.${y}),and(owner_id.eq.${y},friend_id.eq.${x})`);
}

export type CompareAccess = { ok: true; viewer: any; friend: any } | { ok: false; reason: "not_friends" | "no_permission" | "not_subscribed" | "no_chart" };

/** The one access check for friend synastry: friendship, the friend's permission, the viewer's plan, both charts.
 *  Used when starting a reading, while writing it, and every time it's opened (including from an old link). */
export async function compareAccess(viewerId: string, friendId: string): Promise<CompareAccess> {
  if (!(await areFriends(viewerId, friendId))) return { ok: false, reason: "not_friends" };
  if (!(await allowed(friendId, viewerId, "compare_allowed"))) return { ok: false, reason: "no_permission" };
  const db = supabaseAdmin();
  const [{ data: viewer }, { data: friend }] = await Promise.all([
    db.from("profiles").select("*").eq("id", viewerId).maybeSingle(),
    db.from("profiles").select("*").eq("id", friendId).maybeSingle(),
  ]);
  if (!isSubscriber(viewer?.tier)) return { ok: false, reason: "not_subscribed" };
  if (!viewer?.birth_date || !friend?.birth_date) return { ok: false, reason: "no_chart" };
  return { ok: true, viewer, friend };
}

export const CLOSED_REASON: Record<Exclude<CompareAccess, { ok: true }>["reason"], string> = {
  not_friends: "You're no longer friends on Vertex Point, so this reading is closed.",
  no_permission: "Your friend has turned off chart comparison, so this reading is closed for now.",
  not_subscribed: "Synastry with friends is part of Vertex Point Monthly. Rejoin to open this reading again.",
  no_chart: "One of you hasn't saved birth details yet.",
};

/** Same two charts + same relationship = same reading. Changing either birth details or the relationship makes a new one. */
function chartKey(a: any, b: any, relationship: string) {
  const f = (p: any) => [p.id, p.birth_date, p.birth_time ?? "", p.latitude, p.longitude, p.timezone].join("|");
  return createHash("sha256").update(`${f(a)}#${f(b)}#${relationship}`).digest("hex").slice(0, 40);
}

/** Open (or reuse) the viewer's full synastry reading with a friend. Doesn't use the monthly reading allowance. */
export async function openFriendReading(viewerId: string, friendId: string, relationship: string): Promise<{ ok: true; readingId: string } | { ok: false; error: string; status: number }> {
  if (!isWho(relationship)) return { ok: false, error: "Choose who this is to you.", status: 400 };
  const access = await compareAccess(viewerId, friendId);
  if (!access.ok) return { ok: false, error: CLOSED_REASON[access.reason], status: 403 };
  const key = chartKey(access.viewer, access.friend, relationship);
  const db = supabaseAdmin();
  const { data: existing } = await db.from("readings").select("id").eq("user_id", viewerId).eq("friend_id", friendId)
    .eq("chart_key", key).neq("status", "failed").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing) return { ok: true, readingId: existing.id };
  const { data: r } = await db.from("readings").insert({
    user_id: viewerId, kind: "synastry", friend_id: friendId, relationship, chart_key: key,
    title: `You & ${access.friend.name || "your friend"}`, deliver_at: new Date().toISOString(),
    paid: true, // included with the membership; paid readings aren't counted against the monthly allowance
  }).select("id").single();
  if (!r) return { ok: false, error: "Couldn't start the reading. Try again.", status: 500 };
  after(() => writeNow([r.id]));
  return { ok: true, readingId: r.id };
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
