import { redirect } from "next/navigation";
import Link from "next/link";
import ChartWheel from "@/components/ChartWheel";
import AskQuestion from "@/components/AskQuestion";
import { bigThree } from "@/lib/friends";
import PushButton from "@/components/PushButton";
import { CheckoutButton, ManageBillingButton, BuyButton } from "@/components/BillingButtons";
import BuyCompatibility from "@/components/BuyCompatibility";
import { planUsedThisMonth, allowanceStart } from "@/lib/quota";
import { monthThemes } from "@/lib/month-ahead";
import { memberPerks } from "@/lib/plans";
import { growthPreview } from "@/lib/growth";
import { currentOffer } from "@/lib/stripe";
import AutoRefresh from "@/components/AutoRefresh";
import StartFullChart from "@/components/StartFullChart";
import TextAFriend from "@/components/TextAFriend";
import WritingLoader from "@/components/WritingLoader";
import { readingCards, cardState, KIND_NAME, displayTitle, sameReport } from "@/lib/reading-status";
import Numerology from "@/components/Numerology";
import SeeingNumbersCard from "@/components/SeeingNumbersCard";
import { mostLogged } from "@/lib/seeing-numbers";
import OfferSummary from "@/components/OfferSummary";
import PeopleCharts from "@/components/PeopleCharts";
import { peopleFor, arrange } from "@/lib/chart-people";
import StripePreconnect from "@/components/StripePreconnect";
import { offer, availability, viewerPrice } from "@/lib/offers";
import InviteCard from "@/components/InviteCard";
import SharePrompt from "@/components/SharePrompt";
import { FEATURES } from "@/lib/features";
import { getInviteCode, inviteLink, inviteStatus, sharePrompt } from "@/lib/referrals";
import { SIGN_ART } from "@/lib/sign-art";
import { currentUser, supabaseAdmin, isAdmin } from "@/lib/supabase";
import { natalChart } from "@/lib/engine/natal";
import { birthFromRow } from "@/lib/pipeline";
import { TIERS, Tier, QUESTION_MENU, ONE_TIME, AUDIO_DELIVERY_NOTE, MONTHLY_TERMS } from "@/lib/config";
import { BLACK_FRIDAY, LAUNCH_DEEPDIVE, freeDeepDiveAvailable } from "@/lib/promo";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ plan?: string; upgraded?: string; bought?: string; session_id?: string }> }) {
  const { plan, upgraded, bought, session_id } = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/dashboard${plan ? `?plan=${plan}` : ""}`)}`);
  const db = supabaseAdmin();
  const { data: profile } = await db.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile?.birth_date) redirect("/onboarding");

  const tier = TIERS[profile.tier as Tier];
  // Back from Stripe Checkout (/api/checkout/return has already confirmed the payment): find this purchase's own reading
  let boughtReadingId: string | null = null;
  if (bought) {
    const q = db.from("purchases").select("reading_id").eq("user_id", user.id);
    const { data: pu } = session_id ? await q.eq("stripe_session_id", session_id).maybeSingle()
      : await q.eq("product", bought).order("created_at", { ascending: false }).limit(1).maybeSingle();
    boughtReadingId = pu?.reading_id ?? null;
  }
  const { data: readings } = await db.from("readings").select("id,kind,title,status,attempts,person_id,friend_id,relationship,deliver_at,delivered_at,read_at,created_at,claimed_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  // Saved reports with no text (an older write that came back empty): never listed as ready
  const { data: blankRows } = await db.from("readings").select("id").eq("user_id", user.id).not("delivered_at", "is", null).or("body.is.null,body.eq.");
  const blank = new Set((blankRows ?? []).map(b => b.id));
  const allDelivered = (readings ?? []).filter(r => r.delivered_at).sort((a, b) => b.delivered_at!.localeCompare(a.delivered_at!));
  // A blank copy is dropped when a finished copy of the same report exists; otherwise it stays, marked, with a free rewrite
  const delivered = allDelivered.filter(r => !blank.has(r.id) || !allDelivered.some(n => n.id !== r.id && !blank.has(n.id) && sameReport(n, r as any)));
  // Synastry lives under each person below; this list keeps the viewer's own charts (Deep Dive, transits, Month Ahead)
  const byPerson = await peopleFor(user.id, (readings ?? []).filter(r => !blank.has(r.id)));
  const peopleView = arrange(byPerson.groups);
  const inPeople = new Set(byPerson.groups.flatMap(g => g.comparisons.map(c => c.id)));
  const ownCharts = delivered.filter(r => !inPeople.has(r.id));
  const onTheWay = (readings ?? []).filter(r => !r.delivered_at && r.status !== "failed");
  const natalPending = onTheWay.some(r => r.kind === "natal");
  // Each reading being written (or that failed) gets its own card with its own status
  const cards = readingCards(readings ?? []);
  const active = cards.some(c => c.state !== "failed");
  const personIds = [...new Set(cards.map(c => c.personId).filter(Boolean))] as string[];
  const { data: cardPeople } = personIds.length ? await db.from("people").select("id,name").in("id", personIds) : { data: [] as { id: string; name: string }[] };
  const whoOf = (pid: string | null) => cardPeople?.find(p => p.id === pid)?.name ?? null;
  const boughtRow = boughtReadingId ? (readings ?? []).find(r => r.id === boughtReadingId) ?? null : null;
  const boughtState = boughtRow ? cardState(boughtRow) : null;
  const boughtBF = bought === BLACK_FRIDAY.product;
  const boughtLaunch = bought === LAUNCH_DEEPDIVE.product;
  const boughtFree = boughtBF || boughtLaunch;
  const boughtName = bought ? (boughtLaunch ? ONE_TIME.deepdive.label : bought === "synastry" || bought === "extra" || boughtBF ? KIND_NAME.synastry : ONE_TIME[bought as keyof typeof ONE_TIME]?.label ?? "reading") : "";
  const compat = await currentOffer("synastry");
  const synView = await viewerPrice("synastry", user.id); // Free only while this account can still claim it
  const bonusUntil = profile.tier === "free" && profile.bonus_timeline_until && new Date(profile.bonus_timeline_until) > new Date()
    ? new Date(profile.bonus_timeline_until) : null;
  const askedThisMonth = await planUsedThisMonth(user.id, profile.timezone, "question", profile.stripe_subscription_id);
  // Members on the original $18 plan keep their original perks
  const perks = await memberPerks(profile);
  const compatThisMonth = perks.compatPerMonth ? await planUsedThisMonth(user.id, profile.timezone, "synastry", profile.stripe_subscription_id) : 0;
  const periodStart = perks.compatPerMonth ? await allowanceStart(profile.stripe_subscription_id, profile.timezone) : "";
  // The allowance renews on the member's billing day
  const renews = perks.compatPerMonth ? (() => { const d = new Date(periodStart); d.setUTCMonth(d.getUTCMonth() + 1); return d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: profile.timezone }); })() : undefined;
  const ahead = profile.tier !== "free" ? monthThemes(birthFromRow(profile)) : [];
  const { data: people } = await db.from("people").select("id,name,relationship,birth_date,birth_time,birth_place,latitude,longitude,timezone")
    .eq("user_id", user.id).eq("purchased", false).order("created_at");
  const friends = (people ?? []).map(f => ({ ...f, birth_place: f.birth_place ?? "", big3: bigThree(birthFromRow(f)) }));

  const chart = natalChart(birthFromRow(profile));
  const { data: sightings } = await db.from("journal_entries").select("number_raw,number_norm,seen_at").eq("user_id", user.id).limit(1000);
  const askShare = await sharePrompt(user.id);
  const invite = FEATURES.referrals ? { code: await getInviteCode(user.id), state: await inviteStatus(user.id) } : null;
  const wantPlan = plan === "timeline" || plan === "deep" ? plan : null;
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: profile.timezone });
  const kindLabel: Record<string, string> = { natal: "your chart reading", question: "an answer to your question", synastry: "your Synastry chart", yearahead: "your Upcoming Transits (next 12 months)", timeline: "your Month Ahead", fullchart: "your Natal Chart Deep Dive" };
  const can = await availability(); // a buy button shows only when Stripe charges exactly the price shown
  const hasTransits = (readings ?? []).some(r => r.kind === "yearahead" && r.status !== "failed");
  // The latest finished forecast, so the preview and the Upcoming Transits row open it directly
  const latestTransits = allDelivered.find(r => r.kind === "yearahead" && !blank.has(r.id)) ?? null;
  // Deep Dive owners: a personal Upcoming Transits preview that links into their own Deep Dive
  const myDeepDive = (readings ?? []).find(r => r.kind === "fullchart" && r.delivered_at);
  const growth = myDeepDive ? growthPreview(birthFromRow(profile)) : null;
  const hasDeepDive = (readings ?? []).some(r => r.kind === "fullchart" && r.status !== "failed");
  const freeDD = !hasDeepDive && (await freeDeepDiveAvailable(user.id));
  const monthly = TIERS.deep.price.replace(" / ", "/");
  const hasFullChart = (readings ?? []).some(r => r.kind === "fullchart" && r.status !== "failed");

  return (
    <div className="wrap dash">
      <StripePreconnect />
      <aside>
        <ChartWheel label={`${profile.name}'s natal chart`} planets={chart.planets}
          cusps={chart.houseCusps?.map(h => h.lon)} asc={chart.angles?.[0].lon ?? null} aspects={chart.aspects} />
        <div className="panel">
          <h3>{profile.name}</h3>
          <p style={{ margin: 0 }}>☉ {chart.bigThree.sun}<br />☽ {chart.bigThree.moon}<br />AC {chart.bigThree.ascendant}</p>
          <p className="hint" style={{ marginTop: 10 }}>{profile.birth_place} · <Link href="/onboarding">Edit birth details</Link></p>
        </div>
      </aside>

      <div>
        {upgraded && <div className="notice">You're in. Your first timeline arrives within the next three days, on a surprise day.</div>}
        {bought && bought !== "audio" && (
          <div className="notice" role="status">
            {boughtRow?.delivered_at ? <>Your {boughtName} is ready. <Link href={`/reading/${boughtRow.id}`}>Open {boughtRow.title ?? "it"}</Link></>
              : boughtState === "failed" || boughtState === "stalled" ? <>{boughtFree ? "Your free" : "Payment received, but your"} {boughtName} hit a problem while being written. Use Try again below: {boughtFree ? "it's still free." : "you won't be charged again."}</>
              : boughtRow ? <>{boughtBF ? "Happy Black Friday! Your free" : boughtLaunch ? "Your free" : "Payment received. Your"} {boughtName}{whoOf(boughtRow.person_id) ? ` for you and ${whoOf(boughtRow.person_id)}` : ""} is being written now.</>
              : session_id ? <>We're confirming your payment with Stripe, and your {boughtName} will start as soon as it's confirmed. If nothing changes within a minute, check that you're signed in with the email you paid with. This account is {user.email}.</>
              : <>We couldn't find a {boughtName} purchase on this account ({user.email}). If you paid while signed in with a different email, sign out and sign in with that one: your reading is tied to that account.</>}
          </div>
        )}
        {bought === "audio" && AUDIO_DELIVERY_NOTE && <div className="notice" role="status">Your Personal Chart Podcast is preordered. {AUDIO_DELIVERY_NOTE}</div>}
        {wantPlan && TIERS[wantPlan].forSale && profile.tier === "free" && can.deep && (
          <div className="panel">
            <h3>Finish joining {TIERS[wantPlan].label}</h3>
            <OfferSummary offer={offer("deep")} step="Pay securely with Stripe. Cancel any time." />
            <CheckoutButton tier={wantPlan} label={`Join monthly, ${monthly}`} />
          </div>
        )}

        {askShare && <SharePrompt inviter={askShare.inviter} />}
        <h2 id="readings">My Charts</h2>
        {(active || (bought && session_id && !boughtRow)) && <AutoRefresh seconds={8} />}
        {bonusUntil && (
          <div className="notice">
            Your Compatibility reading came with a free month of timeline readings, until {fmt(bonusUntil.toISOString())}. It's included once, with your first Compatibility reading.
            {can.deep && <> Want it every month? <a href="/dashboard?plan=deep">Join monthly, {monthly}</a></>}
          </div>
        )}
        {cards.map(c => (
          <WritingLoader key={c.id} id={c.id} kind={c.kind} state={c.state} since={c.since} who={whoOf(c.personId)}
            sign={chart.planets[0].sign} art={SIGN_ART[chart.planets[0].sign]} />
        ))}
        {onTheWay.length > 0 && (
          <p className="onway">
            On the way: {onTheWay.map(r => kindLabel[r.kind]).join(", ")}.{" "}
            {active ? "This page refreshes on its own." : "Each arrives on a surprise day."}
          </p>
        )}
        {delivered.length === 0 && onTheWay.length === 0 && <p className="onway">Your saved charts will appear here.</p>}
        <ul className="inbox">
          {ownCharts.map(r => (
            <li key={r.id} className={r.read_at ? "" : "unread"}>
              <Link href={`/reading/${r.id}`}><span className="t">{displayTitle(r)}{blank.has(r.id) && <span className="hint"> · Didn&apos;t finish writing. Open to write it again, free</span>}</span><span className="d">{fmt(r.delivered_at!)}</span></Link>
            </li>
          ))}
        </ul>
        <PeopleCharts pinned={peopleView.pinned} others={peopleView.others} hidden={peopleView.hidden} prefs={byPerson.prefsAvailable} />

        {ahead.length > 0 && (
          <section className="panel month-ahead" id="month-ahead" style={{ marginTop: 32 }}>
            <h3>Your Month Ahead</h3>
            <p className="hint">The broader themes active in your chart over the next 30 days.</p>
            {ahead.map(t => (
              <div key={t.area} className="month-theme">
                <h4>{t.area}</h4>
                <p>{t.intro} {t.tone}</p>
                <ul>{t.transits.map(x => <li key={x.title}>{x.title} <span className="hint">· active until {x.until}</span></li>)}</ul>
              </div>
            ))}
            <p className="hint"><Link href="/today">See today&apos;s piece of it on Today</Link></p>
          </section>
        )}

        <section className="panel" id="friends" style={{ marginTop: 32 }}>
          <h3>{ONE_TIME.synastry.label}</h3>
          <p className="hint">{ONE_TIME.synastry.blurb} <Link href="/synastry?example=1#example">See an example</Link></p>
          {perks.compatPerMonth === 0 && compat && can.synastry && <>{synView.note && <p className="hint"><mark className="marker">{synView.note}</mark></p>}<BuyCompatibility price={synView.priceLine} /></>}
          {/* Friends (invites, permissions, friend synastry, North Node Connections and saved charts) live in one place */}
          <p><Link className="btn" href="/friends">Open Friends</Link></p>
          <p className="hint">Invite friends, choose who can compare charts with you{friends.length ? `, and see your ${friends.length} saved chart${friends.length === 1 ? "" : "s"}` : ""}. {TIERS.deep.label} adds short Synastry and Destiny Connections with friends who opt in. {ONE_TIME.synastry.label} is always a separate one-time purchase.</p>
        </section>

        {!hasDeepDive && (
          <section className="panel">
            <h3>{ONE_TIME.deepdive.label}</h3>
            <p className="hint">{ONE_TIME.deepdive.blurb}</p>
            {can.deepdive
              ? <BuyButton product="deepdive" label={freeDD ? `${LAUNCH_DEEPDIVE.cta} · Free` : `${ONE_TIME.deepdive.cta} · ${ONE_TIME.deepdive.price}`} />
              : <p className="hint">Coming soon.</p>}
          </section>
        )}
        {growth && myDeepDive && (
          <section className="panel growth-preview">
            <p className="growth-kicker">✦ From your Deep Dive&apos;s two-year timeline</p>
            <h3>Where you may be growing: {growth.area}</h3>
            <p>{growth.takeaway}</p>
            {/* Straight to the Deep Dive's timeline, opened; ?open= survives a sign-in round trip */}
            <p><Link href={`/reading/${myDeepDive.id}?open=dd-timeline#dd-timeline`}>Learn more in your Deep Dive</Link>{latestTransits && <> · <Link href={`/reading/${latestTransits.id}`}>Open my {ONE_TIME.yearahead.label}</Link></>}</p>
          </section>
        )}
        {ONE_TIME.yearahead.enabled && (
          <details className="transit-drop" id="transits">
            <summary>{ONE_TIME.yearahead.label}</summary>
            <p className="hint">{ONE_TIME.yearahead.blurb}</p>
            {hasTransits
              ? latestTransits ? <p><Link className="btn small" href={`/reading/${latestTransits.id}`}>Open my {ONE_TIME.yearahead.label}</Link></p> : <p className="hint">Yours is being written. It appears in My Charts when it&apos;s ready.</p>
              : can.yearahead
                ? <BuyButton product="yearahead" label={`${ONE_TIME.yearahead.cta} · ${ONE_TIME.yearahead.price}`} />
                : <p className="hint">Coming soon.</p>}
          </details>
        )}
        {isAdmin(user.email) && !hasDeepDive && (
          <section className="panel">
            <h3>Natal Chart Deep Dive: admin test</h3>
            <p className="hint">Writes the Deep Dive for this account without a payment. Only admins see this.</p>
            <StartFullChart />
          </section>
        )}

        <section className="panel plan-monthly-card" id="monthly">
          <h3>{TIERS.deep.label}</h3>
          {profile.tier === "free" ? (
            <>
              <ul className="doc-list">{TIERS.deep.perks.map(x => <li key={x}>{x}</li>)}</ul>
              <p className="plan-price">{monthly}</p>
              {can.deep ? <CheckoutButton tier="deep" label={`Join monthly, ${monthly}`} /> : <p className="hint">Coming soon.</p>}
              <p className="hint" style={{ marginTop: 10 }}>You're on the free plan. {MONTHLY_TERMS}</p>
            </>
          ) : (
            <>
              <p className="hint">You're a member{profile.tier === "timeline" ? " on the earlier Timeline plan" : ""}. Your Month Ahead forecast arrives in My Charts each month{perks.questionsPerMonth > 0 ? ", and your plan keeps its personal insights and compatibility readings" : ""}. Cancel any time below; member features stay on until the end of the month you've paid for.</p>
              {profile.tier === "timeline" && can.deep && <div style={{ marginBottom: 10 }}><CheckoutButton tier="deep" label={`Switch to ${TIERS.deep.label}, ${monthly}`} /></div>}
              {perks.questionsPerMonth > 0 && (
                <AskQuestion menu={QUESTION_MENU} remaining={Math.max(0, perks.questionsPerMonth - askedThisMonth)} perMonth={perks.questionsPerMonth}
                  buyPrice={ONE_TIME.question.enabled ? ONE_TIME.question.price : undefined} />
              )}
              <ManageBillingButton />
            </>
          )}
        </section>

        <section className="panel alerts-panel">
          <h3>Turn on browser notifications</h3>
          <p>Get a notification on this device when a chart or your Month Ahead is ready. These come from your browser, not by text, and you can turn them off in your browser settings.</p>
          <PushButton vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} label="Turn on browser notifications" />
        </section>

        <details className="full dash-fold" id="numerology">
          <summary>Numerology &amp; number journal</summary>
          <SeeingNumbersCard top={mostLogged(sightings ?? [])} />
          <div className="panel">
            <Numerology birthDate={profile.birth_date} serverYear={new Date().getUTCFullYear()} compact />
          </div>
        </details>

        {invite && <InviteCard link={invite.code ? inviteLink(invite.code) : null} state={invite.state} />}
        {!invite && <TextAFriend url={`${process.env.NEXT_PUBLIC_SITE_URL || "https://vertexpoint.talk"}/chart`} />}
      </div>
    </div>
  );
}
