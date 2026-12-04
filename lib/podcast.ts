// "Hear your chart as a podcast": a $25 one-time audio add-on to a completed Synastry chart.
// 15 spots, held server-side (supabase/010). Hidden until everything it needs is configured (podcastReady).
// Delivery is by email: an order confirmation when paid, and a private listening link when the audio is attached.
// Texting is optional: it is only used when Twilio is configured and an order has a phone number.
import { Resend } from "resend";
import { BRAND } from "./config";
import { supabaseAdmin } from "./supabase";
import { stripe, priceMatches, priceIdForLookupKey, ensureCustomer } from "./stripe";

/** Retired: podcast pre-orders are no longer sold. Paid orders still play back (PodcastSection), and the
 *  order routes refuse new checkouts while this is false. */
export const PODCAST_SALES_OPEN = false;
export const PODCAST = { price: "$25", lookupKey: "podcast_addon_25", spots: 15, cta: "Order my podcast · $25" };
/** The offer line shown on Charts & Plans and on the completed Synastry chart */
export const PODCAST_COPY = `Your Synastry Podcast · ${PODCAST.price} one time. Emily explains your chart comparison in her own voice. Delivered by email within 5 days`;
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://vertexpoint.talk";
const smsReady = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
const emailReady = () => !!process.env.RESEND_API_KEY;

/** What's missing before the offer can be shown (empty = ready). Texting is optional and never listed here. */
export async function podcastMissing(): Promise<string[]> {
  const missing: string[] = [];
  if (!PODCAST_SALES_OPEN) missing.push("PODCAST_SALES_OPEN (podcast pre-orders are retired)");
  if (process.env.FEATURE_PODCAST_ADDON !== "on") missing.push("FEATURE_PODCAST_ADDON=on");
  if (!emailReady()) missing.push("RESEND_API_KEY (for the order and listening-link emails)");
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

/** Hold a spot and open a $25 Stripe checkout for this chart. Nothing is asked for beyond the chart itself:
 *  delivery goes to the account's email. */
export async function startPodcastCheckout(user: { id: string; email?: string | null }, readingId: string) {
  if (!PODCAST_SALES_OPEN) return { error: "Podcast pre-orders are no longer sold.", status: 410 };
  if (!(await podcastReady())) return { error: "This isn't available yet.", status: 400 };
  const db = supabaseAdmin();
  const { data: r } = await db.from("readings").select("id,kind,delivered_at").eq("id", readingId).eq("user_id", user.id).maybeSingle();
  if (!r || r.kind !== "synastry" || !r.delivered_at) return { error: "Your Synastry chart needs to be ready first.", status: 400 };
  // The RPC needs a phone column value (NOT NULL); none is collected, so it is stored empty
  const { data: orderId, error } = await db.rpc("reserve_podcast_spot", { p_user: user.id, p_reading: readingId, p_phone: "", p_limit: PODCAST.spots });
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
    // The RPC records sms_consent as true by default; no texting is asked for, so record that honestly
    await db.from("podcast_orders").update({ stripe_session_id: session.id, sms_consent: false }).eq("id", orderId);
    return { url: session.url! };
  } catch (e) {
    await db.from("podcast_orders").update({ status: "expired" }).eq("id", orderId); // give the spot back
    console.error("podcast checkout", e);
    return { error: "Checkout didn't open. Try again.", status: 500 };
  }
}

/** Payment confirmed (webhook). Safe to call any number of times: only a held order becomes paid, and only that
 *  first change sends the order confirmation. */
export async function markPodcastPaid(orderId: string) {
  const { data } = await supabaseAdmin().from("podcast_orders").update({ status: "paid" }).eq("id", orderId)
    .in("status", ["reserved", "expired"]).select("user_id,reading_id").maybeSingle();
  if (data) await sendOrderConfirmation(data.user_id, data.reading_id).catch(e => console.error("podcast confirmation email", e));
}
/** Checkout abandoned or expired: the spot goes back */
export async function releasePodcastSpot(sessionId: string) {
  await supabaseAdmin().from("podcast_orders").update({ status: "expired" }).eq("stripe_session_id", sessionId).eq("status", "reserved");
}

/** Attach the finished audio (manual first batch) and send the one ready notice: an email with a private listening link,
 *  plus a text when the order has a phone number and texting is configured. */
export async function attachPodcastAudio(orderId: string, audioUrl: string): Promise<{ ok: boolean; emailed: boolean; texted: boolean; error?: string }> {
  if (!/^https:\/\//.test(audioUrl)) return { ok: false, emailed: false, texted: false, error: "Use an https link to the audio file." };
  const db = supabaseAdmin();
  const { data: o } = await db.from("podcast_orders").update({ audio_url: audioUrl }).eq("id", orderId).eq("status", "paid").select("id,user_id,reading_id,phone").maybeSingle();
  if (!o) return { ok: false, emailed: false, texted: false, error: "That order isn't paid." };
  // Claim the notice first, so two clicks can't send it twice
  const { data: claim } = await db.from("podcast_orders").update({ texted_at: new Date().toISOString() }).eq("id", orderId).is("texted_at", null).select("id").maybeSingle();
  if (!claim) return { ok: true, emailed: false, texted: false };
  const link = `${SITE}/reading/${o.reading_id}#podcast`;
  const emailed = await sendReadyEmail(o.user_id, link).catch(() => false);
  const texted = o.phone ? await sendText(o.phone, `Your Vertex Point podcast is ready: ${link}`) : false;
  if (!emailed && !texted) await db.from("podcast_orders").update({ texted_at: null }).eq("id", orderId); // let it be retried
  return { ok: true, emailed, texted };
}

// ---- email (Resend) ----

async function accountEmail(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin().from("profiles").select("email").eq("id", userId).maybeSingle();
  return data?.email ?? null;
}

async function sendEmail(to: string, subject: string, body: string, buttonText: string, link: string): Promise<boolean> {
  if (!emailReady()) return false;
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: `${BRAND.name} <${BRAND.emailFrom}>`, to, subject,
      html: `<div style="font-family:Georgia,serif;max-width:520px;margin:auto;padding:32px;background:#0f0b1e;color:#efe7ff;border-radius:16px">
        <p style="letter-spacing:.2em;font-size:12px;color:#c9a96e;text-transform:uppercase">${BRAND.name}</p>
        <h1 style="font-weight:normal;font-size:26px">${subject}</h1>
        <p style="font-size:17px">${body}</p>
        <p><a href="${link}" style="display:inline-block;background:#c9a96e;color:#0f0b1e;padding:12px 22px;border-radius:999px;text-decoration:none">${buttonText}</a></p>
        <p style="font-size:12px;color:#9b8fbf">This link opens your chart when you're signed in. Please keep it to yourself.</p>
        <p style="font-size:12px;color:#9b8fbf">${BRAND.disclaimer}</p></div>`,
    });
    if (error) console.error("podcast email", error);
    return !error;
  } catch (e) {
    console.error("podcast email", e);
    return false;
  }
}

async function sendOrderConfirmation(userId: string, readingId: string) {
  const to = await accountEmail(userId);
  if (!to) return false;
  return sendEmail(to, "Your Synastry podcast order is confirmed",
    `Thanks for your order. Emily is recording your chart comparison in her own voice. We'll email you a private link as soon as it's ready, within 5 days.`,
    "View my chart", `${SITE}/reading/${readingId}#podcast`);
}

async function sendReadyEmail(userId: string, link: string) {
  const to = await accountEmail(userId);
  if (!to) return false;
  return sendEmail(to, "Your Synastry podcast is ready",
    `Emily's recording of your chart comparison is ready to listen to.`, "Listen to my podcast", link);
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
