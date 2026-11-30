import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { offer, availability, OfferKey } from "@/lib/offers";
import { TIERS } from "@/lib/config";
import { memberPerks } from "@/lib/plans";
import { normalizeWho } from "@/lib/relationship";
import OfferSummary from "@/components/OfferSummary";
import StripePreconnect from "@/components/StripePreconnect";
import BirthForm from "@/components/BirthForm";
import { BuyButton, CompareStart } from "@/components/BillingButtons";
import { emilyReady, EMILY_NAME } from "@/lib/emily";
import { freeSynastryAvailable, BLACK_FRIDAY, freeDeepDiveAvailable, LAUNCH_DEEPDIVE } from "@/lib/promo";

export const metadata: Metadata = { title: "Checkout · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

/** One-time readings: signed in, birth details saved, then their details (synastry) and Stripe checkout */
export default async function Buy({ params, searchParams }: { params: Promise<{ product: string }>; searchParams: Promise<{ canceled?: string; friend?: string; with?: string }> }) {
  const { product } = await params;
  if (product !== "synastry" && product !== "yearahead" && product !== "deepdive") notFound();
  const o = offer(product as OfferKey);
  const { canceled, friend: friendId, with: withWho } = await searchParams;
  // "Run synastry with Emily": she's the second person; the visitor's own saved chart is the first
  const withEmily = product === "synastry" && withWho === "emily" && emilyReady();
  const here = `/buy/${product}${withEmily ? "?with=emily" : ""}`;
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(here)}`);
  const db = supabaseAdmin();
  const { data: profile } = await db.from("profiles").select("birth_date,tier,name,stripe_subscription_id").eq("id", user.id).maybeSingle();
  if (!profile?.birth_date) redirect(`/onboarding?next=${encodeURIComponent(here)}`);
  const ok = (await availability())[o.key];
  // Black Friday: their first synastry reading is free (no card needed)
  const freeDD = product === "deepdive" && (await freeDeepDiveAvailable(user.id));
  const free = freeDD || (product === "synastry" && (await freeSynastryAvailable(user.id)));
  const cta = freeDD ? `${LAUNCH_DEEPDIVE.cta} · Free` : free ? `${o.cta} · Free` : `${o.cta} · ${o.price}`;
  // One Deep Dive per account: anyone who already has theirs is sent to it, not to checkout
  const { data: mine } = product === "deepdive"
    ? await db.from("readings").select("id,delivered_at").eq("user_id", user.id).eq("kind", "fullchart").neq("status", "failed").limit(1).maybeSingle()
    : { data: null };
  // From Saved Friends: both people are already known
  const { data: friend } = product === "synastry" && friendId
    ? await db.from("people").select("id,name,birth_date,birth_time,birth_place,relationship").eq("id", friendId).eq("user_id", user.id).eq("purchased", false).maybeSingle()
    : { data: null };
  return (
    <section className="narrow" style={{ padding: "36px 22px 90px", maxWidth: 560 }}>
      <StripePreconnect />
      <h1 style={{ fontSize: "var(--step-3)" }}>{o.label}</h1>
      <OfferSummary offer={free ? { ...o, priceLine: "Free" } : o} step={withEmily ? `${EMILY_NAME}'s chart is already in, so it's written for you right away${free ? ". No card needed." : " after you pay securely with Stripe."}` : freeDD ? "It's written for you right away from your saved birth details. No card needed." : free ? "Add their birth details and it's written for you right away. No card needed." : product === "synastry" ? "Add their birth details, then pay securely with Stripe." : "Pay securely with Stripe, and it's written for you right away."} />
      {freeDD && <div className="notice" role="status"><strong>Cyber Monday:</strong> your Natal Chart Deep Dive is free (usually {o.price}). One per account, through {BLACK_FRIDAY.endsLabel}. No card needed.</div>}
      {free && !freeDD && <div className="notice" role="status"><strong>Cyber Monday:</strong> your first Full Synastry is free (usually {o.price}). One per account, through {BLACK_FRIDAY.endsLabel}. No card needed.</div>}
      {/* A Deep Dive is always written for the signed-in account's own chart; it can't be bound to someone else's */}
      {product === "deepdive" && <p className="hint">For {profile.name || "you"}, from your own saved birth details.</p>}
      {product === "deepdive" && friendId && <div className="notice" role="status">A Deep Dive is written for your own chart. A friend&apos;s or saved chart&apos;s natal context is used automatically in Full Synastry, when they allow it.</div>}
      {canceled && <div className="notice">Checkout was canceled, so you haven't been charged. You can try again below.</div>}
      {mine ? (
        <>
          <p>You already have your Natal Chart Deep Dive, so there's nothing to pay.</p>
          <Link className="btn" href={mine.delivered_at ? `/reading/${mine.id}` : "/dashboard"}>{mine.delivered_at ? "Open my Deep Dive" : "Go to My Charts"}</Link>
        </>
      ) : !ok ? (
        <p>This chart isn't available to buy right now. Please check back soon.</p>
      ) : product === "synastry" ? (
        <>
          {(await memberPerks(profile)).compatPerMonth > 0 && (
            <p className="hint">Your original Vertex Point Monthly plan includes compatibility readings each month. <Link href="/friends#saved">Use one from Saved charts</Link> instead of paying.</p>
          )}
          <p>{o.blurb} <Link href="/synastry?example=1#example">See an example</Link>.</p>
          {withEmily ? (
            <div className="buy-pair">
              <h2 style={{ fontSize: "var(--step-1)" }}>You + {EMILY_NAME}</h2>
              <p className="hint">{profile.name || "You"}: from your saved birth details. {EMILY_NAME}: already in, chart ready.</p>
              <CompareStart preset="emily" label={cta} />
              <p className="hint"><Link href="/buy/synastry">Compare with someone else instead</Link></p>
            </div>
          ) : friend ? (
            <div className="buy-pair">
              <h2 style={{ fontSize: "var(--step-1)" }}>{profile.name || "You"} and {friend.name}</h2>
              <p className="hint">{friend.name}: born {friend.birth_date}{friend.birth_time ? ` at ${friend.birth_time}` : ", birth time unknown"}{friend.birth_place ? `, ${friend.birth_place}` : ""}. From your Saved Friends.</p>
              <CompareStart friendId={friend.id} label={cta} initialWho={normalizeWho(friend.relationship)} />
              <p className="hint"><Link href="/buy/synastry">Compare with someone else instead</Link></p>
            </div>
          ) : (
            <>
              {friendId && <div className="notice">We couldn't find that saved friend, so enter their details below.</div>}
              <h2 style={{ fontSize: "var(--step-1)" }}>Their birth details</h2>
              <BirthForm endpoint="/api/buy" extra={{ product: "synastry" }} askWho whoHeading="What type of synastry?" theirs nameLabel="Their name" submitLabel={cta} />
            </>
          )}
        </>
      ) : (
        <>
          <p>{o.blurb}{product === "deepdive" && <> <Link href="/deep-dive">See an example</Link>.</>}</p>
          <BuyButton product={product as "yearahead" | "deepdive"} label={product === "deepdive" ? cta : `${o.cta} · ${o.price}`} />
        </>
      )}
      <p className="hint" style={{ marginTop: 24 }}>Your reading appears in <Link href="/dashboard">My Charts</Link> as soon as it's written, usually within a few minutes.{free ? "" : " This is a single payment."} For entertainment and self-reflection.</p>
    </section>
  );
}
