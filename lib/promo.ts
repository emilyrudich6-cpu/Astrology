// Black Friday: one free synastry reading per account, Black Friday through Cyber Monday 2026.
// Change the dates here to move or end the offer; everything else (banners, buttons, checkout) follows.
import { supabaseAdmin } from "./supabase";

export const BLACK_FRIDAY = {
  start: new Date("2026-11-27T05:00:00Z"), // Fri Nov 27, midnight Eastern
  end: new Date("2026-12-01T08:00:00Z"),   // Mon Nov 30, 11:59pm Pacific
  endsLabel: "Cyber Monday",
  product: "bf2026_free_synastry",         // recorded in purchases; kept apart from "synastry" so founding-price counts aren't affected
};

export const blackFridayLive = (now = new Date()) => now >= BLACK_FRIDAY.start && now < BLACK_FRIDAY.end;

/** The purchase key that makes the offer once per account: purchases.stripe_session_id is unique */
const claimKey = (userId: string) => `promo:${BLACK_FRIDAY.product}:${userId}`;

/** True while the offer is on and this account hasn't used its free reading */
export async function freeSynastryAvailable(userId: string | null | undefined): Promise<boolean> {
  if (!userId || !blackFridayLive()) return false;
  const { data } = await supabaseAdmin().from("purchases").select("id").eq("stripe_session_id", claimKey(userId)).maybeSingle();
  return !data;
}

/** Claims the free reading and creates it for this person. Returns the reading id, or null if the account
 *  has already used it (or the offer is over), so the caller can carry on to normal checkout. */
export async function claimFreeSynastry(userId: string, personId: string): Promise<string | null> {
  if (!blackFridayLive()) return null;
  const db = supabaseAdmin();
  const key = claimKey(userId);
  // The unique key means two clicks at once can't both get a free reading
  const { error: taken } = await db.from("purchases").insert({ user_id: userId, product: BLACK_FRIDAY.product, stripe_session_id: key, amount_cents: 0 });
  if (taken) return null;
  const { data: r } = await db.from("readings").insert({
    user_id: userId, kind: "synastry", person_id: personId, title: "Your synastry reading", deliver_at: new Date().toISOString(), paid: true,
  }).select("id").single();
  if (!r) {
    await db.from("purchases").delete().eq("stripe_session_id", key); // give the free reading back so they can try again
    return null;
  }
  await db.from("purchases").update({ reading_id: r.id }).eq("stripe_session_id", key);
  return r.id;
}
