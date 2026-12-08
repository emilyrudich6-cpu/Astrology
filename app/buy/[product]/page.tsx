import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { offer, OfferKey } from "@/lib/offers";
import { isSubscriber } from "@/lib/friendships";
import OfferSummary from "@/components/OfferSummary";
import BirthForm from "@/components/BirthForm";
import { BuyButton, CompareStart } from "@/components/BillingButtons";
import { emilyReady, EMILY_NAME } from "@/lib/emily";
import { freeSynastryAvailable, freeSynastryReadingId, freeDeepDiveAvailable, LAUNCH_DEEPDIVE } from "@/lib/promo";

export const metadata: Metadata = { title: "Free charts · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

/** The two free charts: signed in, birth details saved, then the details (chart comparison) and the chart is written.
 *  Nothing here takes payment. Retired products send people back to Charts & Plans. */
export default async function Buy({ params, searchParams }: { params: Promise<{ product: string }>; searchParams: Promise<{ friend?: string; with?: string }> }) {
  const { product } = await params;
  if (product === "yearahead" || product === "extra" || product === "audio" || product === "question") redirect("/plans");
  if (product !== "synastry" && product !== "deepdive") notFound();
  const o = offer(product as OfferKey);
  const { friend: friendId, with: withWho } = await searchParams;
  // "Compare with Emily": she's the second person; the visitor's own saved chart is the first
  const withEmily = product === "synastry" && withWho === "emily" && emilyReady();
  const here = `/buy/${product}${withEmily ? "?with=emily" : ""}`;
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(here)}`);
  const db = supabaseAdmin();
  const { data: profile } = await db.from("profiles").select("birth_date,tier,name,stripe_subscription_id").eq("id", user.id).maybeSingle();
  if (!profile?.birth_date) redirect(`/onboarding?next=${encodeURIComponent(here)}`);
  const freeDD = product === "deepdive" && (await freeDeepDiveAvailable(user.id));
  const freeSyn = product === "synastry" && (await freeSynastryAvailable(user.id));
  // Used already: the saved comparison is reopened, never offered again as a purchase
  const savedSyn = product === "synastry" && !freeSyn && !withEmily ? await freeSynastryReadingId(user.id) : null;
  const cta = freeDD ? LAUNCH_DEEPDIVE.cta : o.cta;
  // One Deep Dive per account: anyone who already has theirs is sent to it
  const { data: mine } = product === "deepdive"
    ? await db.from("readings").select("id,delivered_at").eq("user_id", user.id).eq("kind", "fullchart").neq("status", "failed").limit(1).maybeSingle()
    : { data: null };
  // A saved friend (from Your People): both details are already known
  const { data: friend } = product === "synastry" && friendId
    ? await db.from("people").select("id,name,birth_date,birth_time,birth_place,relationship").eq("id", friendId).eq("user_id", user.id).eq("purchased", false).maybeSingle()
    : { data: null };
  const member = isSubscriber(profile.tier);
  return (
    <section className="narrow" style={{ padding: "36px 22px 90px", maxWidth: 560 }}>
      <h1 style={{ fontSize: "var(--step-3)" }}>{o.label}</h1>
      <OfferSummary offer={{ ...o, priceLine: freeDD || freeSyn ? "Free" : o.priceLine }} step={withEmily ? `${EMILY_NAME}'s chart is already in, so the comparison is written for you right away. No card needed.` : freeDD ? "It's written for you right away from your saved birth details. No card needed." : freeSyn ? "Enter two sets of birth details and choose the kind of connection. It's written for you right away. No card needed." : "Your free chart comparison is used. See the notes below."} />
      {freeDD && <div className="notice" role="status"><strong>Free:</strong> your full natal chart is free. One per account. No card needed.</div>}
      {freeSyn && <div className="notice" role="status"><strong>Free:</strong> your chart comparison is free. One per account. No card needed.</div>}
      {/* A Deep Dive is always written for the signed-in account's own chart */}
      {product === "deepdive" && <p className="hint">For {profile.name || "you"}, from your own saved birth details.</p>}
      {product === "deepdive" && friendId && <div className="notice" role="status">A Deep Dive is written for your own chart. A friend&apos;s chart is compared in a chart comparison.</div>}
      {mine ? (
        <>
          <p>You already have your full natal chart, so there&apos;s nothing to do here.</p>
          <Link className="btn" href={mine.delivered_at ? `/reading/${mine.id}` : "/dashboard"}>{mine.delivered_at ? "Open my full natal chart" : "Go to My Charts"}</Link>
        </>
      ) : product === "deepdive" ? (
        freeDD ? <BuyButton product="deepdive" label={cta} />
          : <p>Your free full natal chart is already used. It&apos;s in <Link href="/dashboard">My Charts</Link>.</p>
      ) : !freeSyn && !withEmily ? (
        <>
          <p>Your free chart comparison is already used.</p>
          <p><Link className="btn" href={savedSyn ? `/reading/${savedSyn}` : "/dashboard"}>{savedSyn ? "Open my chart comparison" : "Open My Charts"}</Link></p>
          <p className="hint">{member ? <>Compare charts with friends who share theirs from <Link href="/friends">Friends</Link>.</> : <><Link href="/plans">Vertex Point Monthly</Link> adds chart comparisons with friends who share theirs.</>}</p>
        </>
      ) : (
        <>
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
              <CompareStart friendId={friend.id} label={cta} />
              <p className="hint"><Link href="/buy/synastry">Compare with someone else instead</Link></p>
            </div>
          ) : (
            <>
              {friendId && <div className="notice">We couldn&apos;t find that saved friend, so enter their details below.</div>}
              <h2 style={{ fontSize: "var(--step-1)" }}>Their birth details</h2>
              <BirthForm endpoint="/api/buy" extra={{ product: "synastry" }} askConnection theirs nameLabel="Their name" submitLabel={cta} />
            </>
          )}
        </>
      )}
      <p className="hint" style={{ marginTop: 24 }}>Your chart appears in <Link href="/dashboard">My Charts</Link> as soon as it&apos;s written, usually within a few minutes. No card needed. For entertainment and self-reflection.</p>
    </section>
  );
}
