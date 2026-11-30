import { NextResponse, after } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { stripe, currentOffer, priceIdForLookupKey, ensureCustomer, isMissingCustomer } from "@/lib/stripe";
import { ONE_TIME, OneTimeKey, QUESTION_MENU } from "@/lib/config";
import { parseBirth } from "@/lib/validate";
import { claimFreeSynastry, BLACK_FRIDAY, claimFreeDeepDive, LAUNCH_DEEPDIVE } from "@/lib/promo";
import { writeNow } from "@/lib/pipeline";
import { emilyPersonRow } from "@/lib/emily";
import { isWho, normalizeWho } from "@/lib/relationship";
import { memberPerks } from "@/lib/plans";
import { compareAccess, CLOSED_REASON, pairKey } from "@/lib/friendships";

export const maxDuration = 300; // a free (promo) reading is written right after this responds

const RELATIONSHIPS = ["partner", "crush", "ex", "friend", "family", "business partner", "coworker"];

/** Starts a one-time Stripe checkout. The Stripe webhook writes the reading once payment succeeds. */
export async function POST(req: Request) {
  // Everything before checkout runs side by side, so the button opens Stripe as fast as possible
  const [user, body] = await Promise.all([currentUser(), req.json().catch(() => ({}))]);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const product = body.product as OneTimeKey;
  const db = supabaseAdmin();
  const [price, { data: p }] = await Promise.all([
    ONE_TIME[product]?.enabled && process.env.STRIPE_SECRET_KEY ? currentOffer(product).then(o => (o ? priceIdForLookupKey(o.lookupKey) : undefined)) : Promise.resolve(undefined),
    db.from("profiles").select("stripe_customer_id,stripe_subscription_id,birth_date,birth_time,latitude,longitude,timezone,tier").eq("id", user.id).single(),
  ]);
  if (!p?.birth_date) return NextResponse.json({ error: "Add your birth details first." }, { status: 400 });

  if (product === "deepdive") {
    // One Deep Dive per account: never charge for a report they already have
    const { data: have } = await db.from("readings").select("id").eq("user_id", user.id).eq("kind", "fullchart").neq("status", "failed").limit(1);
    if (have?.length) return NextResponse.json({ error: "You already have your Natal Chart Deep Dive. It's in Your readings." }, { status: 400 });
    // Launch offer: the account's Deep Dive is free, no card (already claimed? carry on to Stripe)
    const readingId = await claimFreeDeepDive(user.id);
    if (readingId) {
      after(() => writeNow([readingId]));
      return NextResponse.json({ url: `/dashboard?bought=${LAUNCH_DEEPDIVE.product}` });
    }
  }

  if (!price) return NextResponse.json({ error: "This isn't available right now." }, { status: 400 });
  if (ONE_TIME[product].membersOnly && !(await memberPerks(p)).extras) return NextResponse.json({ error: "Extra readings are part of the original Vertex Point Monthly plan." }, { status: 403 });

  const metadata: Record<string, string> = { user_id: user.id, product };
  if (product === "question") {
    const cat = QUESTION_MENU.find(c => c.key === body.category);
    if (!cat || !cat.questions.includes(body.question)) return NextResponse.json({ error: "Pick a question from the menu." }, { status: 400 });
    metadata.category = cat.key; metadata.question = body.question;
  }
  // Usually made at sign-up already; if not, it's created while their details save
  const customerP = ensureCustomer(user, p.stripe_customer_id);
  customerP.catch(() => {}); // if we return early with an error below, a failure here isn't left unhandled
  if (product === "synastry" && typeof body.friend_account_id === "string" && body.friend_account_id) {
    // Full Synastry with a friend on Vertex Point: their chart stays on their account, only while they allow it
    const fid = body.friend_account_id;
    const access = await compareAccess(user.id, fid);
    if (!access.ok) return NextResponse.json({ error: CLOSED_REASON[access.reason] }, { status: 403 });
    const { data: have } = await db.from("readings").select("id").eq("user_id", user.id).eq("friend_id", fid).neq("status", "failed").limit(1).maybeSingle();
    if (have) return NextResponse.json({ url: `/friends/${fid}?reading=${have.id}` }); // one time per pair: already theirs
    metadata.friend_id = fid;
    metadata.relationship = normalizeWho(body.relationship) ?? "platonic";
    metadata.chart_key = pairKey(access.viewer, access.friend);
    // Cyber Monday: the account's one free Full Synastry also covers a friend on Vertex Point (no card).
    // The same unique claim key as every other claim, so a second click or a second tab can't use it twice.
    const readingId = await claimFreeSynastry(user.id, { friendId: fid, relationship: metadata.relationship, title: `You & ${access.friend.name || "your friend"}` }, metadata.chart_key);
    if (readingId) {
      after(() => writeNow([readingId]));
      return NextResponse.json({ url: `/friends/${fid}?reading=${readingId}` });
    }
  } else if (product === "synastry" && body.preset === "emily") {
    // "Run synastry with Emily": her details come from the server, never from the browser
    const row = emilyPersonRow();
    if (!row) return NextResponse.json({ error: "This isn't available right now." }, { status: 400 });
    const { data: person } = await db.from("people").insert({ user_id: user.id, purchased: true, ...row, relationship: normalizeWho(body.relationship) ?? "platonic" }).select("id").single();
    if (!person) return NextResponse.json({ error: "Couldn't start it. Try again." }, { status: 500 });
    metadata.person_id = person.id;
  } else if (product === "synastry" && typeof body.friend_id === "string" && body.friend_id) {
    // Compare charts from Saved Friends: the reading is for that saved friend, no details to re-enter
    const { data: friend } = await db.from("people").select("id").eq("id", body.friend_id).eq("user_id", user.id).eq("purchased", false).maybeSingle();
    if (!friend) return NextResponse.json({ error: "We couldn't find that friend. Go back and try again." }, { status: 404 });
    // "Who is this to you?" was just answered: the reading is written for that relationship
    if (isWho(body.relationship)) await db.from("people").update({ relationship: normalizeWho(body.relationship) }).eq("id", friend.id);
    metadata.person_id = friend.id;
  } else if (product === "synastry") {
    const parsed = parseBirth(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const relationship = normalizeWho(body.relationship) ?? "platonic";
    const { data: person } = await db.from("people").insert({ user_id: user.id, relationship, purchased: true, ...parsed.value }).select("id").single();
    if (!person) return NextResponse.json({ error: "Couldn't save their details. Try again." }, { status: 500 });
    metadata.person_id = person.id;
  }

  // One time per pair: if this account already has a Full Synastry for these two charts, open it instead of charging
  if (product === "synastry" && metadata.person_id) {
    const { data: person } = await db.from("people").select("birth_date,birth_time,latitude,longitude,timezone").eq("id", metadata.person_id).maybeSingle();
    if (person) {
      metadata.chart_key = pairKey(p, person);
      const { data: have } = await db.from("readings").select("id,delivered_at").eq("user_id", user.id).eq("chart_key", metadata.chart_key).neq("status", "failed").limit(1).maybeSingle();
      if (have) return NextResponse.json({ url: have.delivered_at ? `/reading/${have.id}` : "/dashboard" });
    }
  }

  // Black Friday: the account's first synastry reading is free, no checkout (already used it? carry on to Stripe)
  if (product === "synastry" && metadata.person_id) {
    const readingId = await claimFreeSynastry(user.id, metadata.person_id, metadata.chart_key);
    if (readingId) {
      after(() => writeNow([readingId]));
      return NextResponse.json({ url: `/dashboard?bought=${BLACK_FRIDAY.product}` });
    }
  }

  if (product === "extra") {
    const { data: person } = await db.from("people").select("id").eq("id", body.person_id).eq("user_id", user.id).maybeSingle();
    if (!person) return NextResponse.json({ error: "Choose someone from Your People." }, { status: 400 });
    if (isWho(body.relationship)) await db.from("people").update({ relationship: normalizeWho(body.relationship) }).eq("id", person.id);
    metadata.person_id = person.id;
  }

  const s = stripe();
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const open = (customer: string) => s.checkout.sessions.create({
    mode: "payment", customer, line_items: [{ price, quantity: 1 }], client_reference_id: user.id,
    metadata, allow_promotion_codes: true,
    success_url: `${site}/api/checkout/return?product=${product}&session_id={CHECKOUT_SESSION_ID}`, // Stripe fills in the session id
    cancel_url: product === "synastry" || product === "yearahead" ? `${site}/buy/${product}?canceled=1` : `${site}/dashboard`,
  });
  let session;
  try { session = await open(await customerP); }
  catch (e) {
    if (!isMissingCustomer(e)) throw e;
    session = await open(await ensureCustomer(user, null, true)); // saved under the other mode (test vs live): start a new one
  }
  return NextResponse.json({ url: session.url });
}
