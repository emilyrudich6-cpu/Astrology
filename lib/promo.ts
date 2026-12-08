// Black Friday: one free synastry reading per account, Black Friday through Cyber Monday 2026.
// Change the dates here to move or end the offer; everything else (banners, buttons, checkout) follows.
import { supabaseAdmin } from "./supabase";

export const BLACK_FRIDAY = {
  start: new Date("2026-11-27T05:00:00Z"), // Fri Nov 27, midnight Eastern
  end: new Date("2026-12-01T08:00:00Z"),   // Mon Nov 30, 11:59pm Pacific
  endsLabel: "Cyber Monday",
  product: "bf2026_free_synastry",         // recorded in purchases; kept apart from "synastry" so founding-price counts aren't affected
};

// PROMO_BLACK_FRIDAY=off turns the offer off (used on the stripe-test preview so test payments reach Stripe)
export const blackFridayLive = (now = new Date()) => process.env.PROMO_BLACK_FRIDAY !== "off" && now >= BLACK_FRIDAY.start && now < BLACK_FRIDAY.end;

// Free Chart Comparison: one free Full Synastry per account, always on (no end date). It keeps the Black Friday claim
// key, so accounts that already used theirs stay marked. PROMO_FREE_SYNASTRY=off turns it off.
export const freeSynastryLive = () => process.env.PROMO_FREE_SYNASTRY !== "off";

/** The purchase key that makes the offer once per account: purchases.stripe_session_id is unique */
const claimKey = (userId: string) => `promo:${BLACK_FRIDAY.product}:${userId}`;

/** True while the offer is on and this account hasn't used its free reading */
export async function freeSynastryAvailable(userId: string | null | undefined): Promise<boolean> {
  if (!userId || !freeSynastryLive()) return false;
  const { data } = await supabaseAdmin().from("purchases").select("id").eq("stripe_session_id", claimKey(userId)).maybeSingle();
  return !data;
}

/** The saved reading of this account's free comparison, once it has been used (null if it never was) */
export async function freeSynastryReadingId(userId: string | null | undefined): Promise<string | null> {
  if (!userId) return null;
  const { data } = await supabaseAdmin().from("purchases").select("reading_id").eq("stripe_session_id", claimKey(userId)).maybeSingle();
  return data?.reading_id ?? null;
}

/** Claims the free reading and creates it for this person. Returns the reading id, or null if the account
 *  has already used it (or the offer is over), so the caller can carry on to normal checkout. */
export type SynastryTarget = string | { friendId: string; relationship: string; title: string };
export async function claimFreeSynastry(userId: string, target: SynastryTarget, chartKey?: string, relationship?: string): Promise<string | null> {
  if (!freeSynastryLive()) return null;
  const db = supabaseAdmin();
  const key = claimKey(userId);
  // The unique key means two clicks at once can't both get a free reading
  const { error: taken } = await db.from("purchases").insert({ user_id: userId, product: BLACK_FRIDAY.product, stripe_session_id: key, amount_cents: 0 });
  if (taken) return null;
  // A saved chart (person) or a friend's own account (their chart stays on their account), same as a paid purchase
  const who = typeof target === "string" ? { person_id: target, title: "Your synastry reading", relationship: relationship ?? null }
    : { friend_id: target.friendId, relationship: target.relationship, title: target.title };
  const { data: r } = await db.from("readings").insert({
    user_id: userId, kind: "synastry", ...who, chart_key: chartKey ?? null, deliver_at: new Date().toISOString(), paid: true,
  }).select("id").single();
  if (!r) {
    await db.from("purchases").delete().eq("stripe_session_id", key); // give the free reading back so they can try again
    return null;
  }
  await db.from("purchases").update({ reading_id: r.id }).eq("stripe_session_id", key);
  return r.id;
}

// Free Deep Dive: one free Natal Chart Deep Dive per signed-in account, always on (no end date).
// PROMO_FREE_DEEPDIVE=off turns it off (the regular $27 price then returns everywhere).
export const freeDeepDiveLive = (_now = new Date()) => process.env.PROMO_FREE_DEEPDIVE !== "off";
export const LAUNCH_DEEPDIVE = {
  get on() { return freeDeepDiveLive(); }, // read at request time, never cached at startup
  product: "launch_free_deepdive", // recorded in purchases; kept apart from "deepdive" so paid sales stay separate
  cta: "Claim my free Deep Dive",
};
const deepDiveKey = (userId: string) => `promo:${LAUNCH_DEEPDIVE.product}:${userId}`;

/** True while the offer is on, this account hasn't claimed it, and has no Deep Dive yet */
export async function freeDeepDiveAvailable(userId: string | null | undefined): Promise<boolean> {
  if (!userId || !freeDeepDiveLive()) return false;
  const db = supabaseAdmin();
  const [{ data: used }, { data: have }] = await Promise.all([
    db.from("purchases").select("id").eq("stripe_session_id", deepDiveKey(userId)).maybeSingle(),
    db.from("readings").select("id").eq("user_id", userId).eq("kind", "fullchart").neq("status", "failed").limit(1),
  ]);
  return !used && !have?.length;
}

/** Claims the free Deep Dive and creates the reading. Returns its id, or null if already claimed or the offer is off.
 *  The unique purchase key means repeat or simultaneous clicks can only ever create one free reading. */
export async function claimFreeDeepDive(userId: string): Promise<string | null> {
  if (!freeDeepDiveLive()) return null;
  const db = supabaseAdmin();
  const key = deepDiveKey(userId);
  const { error: taken } = await db.from("purchases").insert({ user_id: userId, product: LAUNCH_DEEPDIVE.product, stripe_session_id: key, amount_cents: 0 });
  if (taken) return null;
  const { data: r } = await db.from("readings").insert({
    user_id: userId, kind: "fullchart", title: "Your Natal Chart Deep Dive", deliver_at: new Date().toISOString(), paid: true,
  }).select("id").single();
  if (!r) {
    await db.from("purchases").delete().eq("stripe_session_id", key); // give it back so they can try again
    return null;
  }
  await db.from("purchases").update({ reading_id: r.id }).eq("stripe_session_id", key);
  return r.id;
}
