// "Hear your chart as a podcast": a $25 one-time audio add-on to a completed Synastry chart.
// 15 spots, held server-side (supabase/010). Hidden until everything it needs is configured (podcastReady).
import { supabaseAdmin } from "./supabase";
import { stripe, priceMatches, priceIdForLookupKey, ensureCustomer } from "./stripe";

export const PODCAST = { price: "$25", lookupKey: "podcast_addon_25", spots: 15, cta: "Pre-order my narrated chart comparison" };
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://vertexpoint.talk";
const smsReady = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);

/** What's missing before the offer can be shown (empty = ready) */
export async function podcastMissing(): Promise<string[]> {
  const missing: string[] = [];
  if (process.env.FEATURE_PODCAST_ADDON !== "on") missing.push("FEATURE_PODCAST_ADDON=on");
  if (!smsReady()) missing.push("TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM (for the audio-ready text)");
  if (!process.env.STRIPE_SECRET_KEY || !(await priceMatches(PODCAST.lookupKey, PODCAST.price, null).catch(() => false))) missing.push(`a ${PODCAST.price} one-time Stripe price with lookup key "${PODCAST.lookupKey}"`);
  const { error } = await supabaseAdmin().from("podcast_orders").select("id", { head: true, count: "exact" }).limit(1);
  if (error) missing.push("the podcast_orders table (supabase/010_podcast_orders.sql)");
  return missing;
}
export const podcastReady = async () => (await podcastMissing()).length === 0;

/** Spots left: paid orders plus checkouts still being held */
export async function spotsLeft(): Promise<number> {
  const { count } = await supabaseAdmin().from("podcast_orders").select("id", { count: "exact", head: true })
    .or(`status.eq.paid,and(status.eq.reserved,reserved_until.gt.${new Date().toISOString()})`);
  return Math.max(0, PODCAST.spots - (count ?? 0));
}
export const spotsLabel = (n: number) => (n <= 0 ? "Sold out" : n === 1 ? "1 spot left" : `${n} spots available`);

/** The buyer's order for a chart, if any */
export async function orderFor(userId: string, readingId: string) {
  const { data } = await supabaseAdmin().from("podcast_orders").select("id,status,audio_url,texted_at").eq("user_id", userId).eq("reading_id", readingId)
    .in("status", ["reserved", "paid"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}

/** Hold a spot and open a $25 Stripe checkout for this chart. No birth details are asked for again. */
export async function startPodcastCheckout(user: { id: string; email?: string | null }, readingId: string, phone: string, consent: boolean) {
  if (!(await podcastReady())) return { error: "This isn't available yet.", status: 400 };
  if (!consent) return { error: "Please agree to one text when your podcast is ready.", status: 400 };
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 10) return { error: "Enter your mobile number, with the area code.", status: 400 };
  const db = supabaseAdmin();
  const { data: r } = await db.from("readings").select("id,kind,delivered_at").eq("id", readingId).eq("user_id", user.id).maybeSingle();
  if (!r || r.kind !== "synastry" || !r.delivered_at) return { error: "Your Synastry chart needs to be ready first.", status: 400 };
  const { data: orderId, error } = await db.rpc("reserve_podcast_spot", { p_user: user.id, p_reading: readingId, p_phone: digits, p_limit: PODCAST.spots });
  if (error || !orderId) return { error: (await spotsLeft()) <= 0 ? "Sorry, the podcast spots are sold out." : "You already have a podcast order for this chart.", status: 409 };
  try {
    const price = await priceIdForLookupKey(PODCAST.lookupKey);
    const { data: prof } = await db.from("profiles").select("stripe_customer_id").eq("id", user.id).maybeSingle();
    const customer = await ensureCustomer(user as any, prof?.stripe_customer_id ?? null);
    const session = await stripe().checkout.sessions.create({
      mode: "payment", customer, line_items: [{ price: price!, quantity: 1 }], client_reference_id: user.id,
      metadata: { user_id: user.id, product: "podcast", podcast_order_id: orderId, reading_id: readingId },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60, // just inside the 35-minute hold
      success_url: `${SITE}/api/checkout/return?product=podcast&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE}/reading/${readingId}?podcast=canceled#podcast`,
    });
    await db.from("podcast_orders").update({ stripe_session_id: session.id }).eq("id", orderId);
    return { url: session.url! };
  } catch (e) {
    await db.from("podcast_orders").update({ status: "expired" }).eq("id", orderId); // give the spot back
    console.error("podcast checkout", e);
    return { error: "Checkout didn't open. Try again.", status: 500 };
  }
}

/** Payment confirmed (webhook or return page). Safe to call any number of times: only a held order becomes paid. */
export async function markPodcastPaid(orderId: string) {
  await supabaseAdmin().from("podcast_orders").update({ status: "paid" }).eq("id", orderId).in("status", ["reserved", "expired"]);
}
/** Checkout abandoned or expired: the spot goes back */
export async function releasePodcastSpot(sessionId: string) {
  await supabaseAdmin().from("podcast_orders").update({ status: "expired" }).eq("stripe_session_id", sessionId).eq("status", "reserved");
}

/** Attach the finished audio (manual first batch) and send the one audio-ready text */
export async function attachPodcastAudio(orderId: string, audioUrl: string): Promise<{ ok: boolean; texted: boolean; error?: string }> {
  if (!/^https:\/\//.test(audioUrl)) return { ok: false, texted: false, error: "Use an https link to the audio file." };
  const db = supabaseAdmin();
  const { data: o } = await db.from("podcast_orders").update({ audio_url: audioUrl }).eq("id", orderId).eq("status", "paid").select("id,reading_id,phone").maybeSingle();
  if (!o) return { ok: false, texted: false, error: "That order isn't paid." };
  // Claim the text first, so two clicks can't send it twice
  const { data: claim } = await db.from("podcast_orders").update({ texted_at: new Date().toISOString() }).eq("id", orderId).is("texted_at", null).select("id").maybeSingle();
  if (!claim) return { ok: true, texted: false };
  const sent = await sendText(o.phone, `Your Vertex Point podcast is ready: ${SITE}/reading/${o.reading_id}#podcast`);
  if (!sent) await db.from("podcast_orders").update({ texted_at: null }).eq("id", orderId); // let it be retried
  return { ok: true, texted: sent };
}

async function sendText(to: string, body: string): Promise<boolean> {
  if (!smsReady()) return false;
  const sid = process.env.TWILIO_ACCOUNT_SID!, auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST", headers: { authorization: `Basic ${auth}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM!, Body: body }),
  }).catch(() => null);
  return !!r?.ok;
}
