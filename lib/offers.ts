// What's for sale, in one place. Three offers only: the Free Deep Dive, the Free Chart Comparison (Full Synastry) and
// the membership. Plans, the homepage, the chart results and the buy pages all read this.
// The one-time paid products (Upcoming Transits, extra comparisons, podcast, paid Deep Dive and paid Full Synastry) are
// retired: no new checkouts, but their existing orders are still fulfilled and stay in My Charts (see config ONE_TIME).
import { TIERS } from "./config";
import { priceMatches } from "./stripe";
import { LAUNCH_DEEPDIVE, freeDeepDiveLive, freeSynastryLive, freeSynastryAvailable, freeDeepDiveAvailable } from "./promo";

export type OfferKey = "synastry" | "deepdive" | "deep";
export interface Offer { key: OfferKey; label: string; price: string; priceLine: string; cta: string; blurb: string; path: string; lookupKey: string; interval: "month" | null }

const FREE_SYNASTRY = {
  label: "Free Chart Comparison", cta: "Compare two charts", price: "Free",
  blurb: "Enter two sets of birth details, choose the kind of connection (romantic, crush, friends, business or family), and get the full chart comparison: both perspectives, easy dynamics, friction points, your strongest contacts and house overlays. One per account, saved for good.",
};

/** The offers in the order they're shown: the two free charts, then the membership */
export const OFFERS: Offer[] = [
  { key: "deepdive", label: "Full Natal Chart", price: "Free", priceLine: "Free", cta: LAUNCH_DEEPDIVE.cta,
    blurb: "Your full natal chart: the angles, every planet and house, the aspects between them, and a timeline of exact dates. One per account.",
    path: "/buy/deepdive", lookupKey: "", interval: null },
  { key: "synastry", label: FREE_SYNASTRY.label, price: FREE_SYNASTRY.price, priceLine: FREE_SYNASTRY.price, cta: FREE_SYNASTRY.cta,
    blurb: FREE_SYNASTRY.blurb, path: "/buy/synastry", lookupKey: "", interval: null },
  { key: "deep", label: TIERS.deep.label, price: TIERS.deep.price, priceLine: TIERS.deep.price.replace(" / ", "/"), cta: "Join monthly", path: "/dashboard?plan=deep",
    blurb: TIERS.deep.blurb, lookupKey: TIERS.deep.stripeLookupKey!, interval: "month" },
];
export const FREE_OFFERS = OFFERS.filter(o => o.interval === null);
export const MONTHLY = OFFERS.find(o => o.key === "deep")!;

export const offer = (k: OfferKey) => OFFERS.find(o => o.key === k)!;

/** The small line beside a free offer's name: who it's for and that it's one per account (null when not offered) */
export function promoNote(k: OfferKey, now = new Date()): string | null {
  if (k === "deepdive" && freeDeepDiveLive(now)) return "Free · one per account";
  if (k === "synastry" && freeSynastryLive()) return "Free · as many as you like";
  return null;
}
/** The offer as it stands right now: the Free Deep Dive shows its claim button while it's on */
export function offerNow(o: Offer, now = new Date()): Offer {
  return o.key === "deepdive" && freeDeepDiveLive(now) ? { ...o, priceLine: "Free", cta: LAUNCH_DEEPDIVE.cta } : o;
}

export interface ViewerPrice { free: boolean; used: boolean; priceLine: string; note: string | null; cta: string; label: string }

/** What one viewer is offered right now, from the same server-side rules the buy routes use:
 *  signed in → Free while this account hasn't used its one; signed out → Free, with the account-required note. */
export async function viewerPrice(k: "synastry" | "deepdive", userId: string | null | undefined, now = new Date()): Promise<ViewerPrice> {
  const o = offer(k);
  const live = k === "deepdive" ? freeDeepDiveLive(now) : freeSynastryLive();
  const available = !!userId && live && (k === "deepdive" ? await freeDeepDiveAvailable(userId) : await freeSynastryAvailable(userId));
  const used = !!userId && live && !available;
  const cta = k === "deepdive" && (available || (!userId && live)) ? LAUNCH_DEEPDIVE.cta : o.cta;
  const note = !live ? null
    : !userId ? (k === "synastry" ? "Free · sign in to get the full comparison" : "Free · account required")
    : available ? (k === "synastry" ? "Free · as many as you like" : "Free · one per account")
    : null;
  const priceLine = used ? "Used" : o.price;
  return { free: available, used, priceLine, note, cta, label: `${cta} · ${priceLine}` };
}

/** The offer a sign-in or sign-up is on its way to, from the "next" address */
export function offerForNext(next: string | null | undefined): Offer | null {
  if (!next) return null;
  let path = next.split("#")[0];
  // "/onboarding?next=/buy/synastry" is still on the way to that offer
  const inner = path.startsWith("/onboarding") ? new URLSearchParams(path.split("?")[1] ?? "").get("next") : null;
  if (inner) path = inner;
  const found = OFFERS.find(o => path === o.path || path.startsWith(o.path + "?") || (o.key === "deep" && /[?&]plan=deep\b/.test(path)));
  return found ? offerNow(found) : null;
}

/** Whether each offer can be taken right now. The free ones need no Stripe price; membership needs its price. */
export async function availability(): Promise<Record<OfferKey, boolean>> {
  const out = { synastry: freeSynastryLive(), deepdive: freeDeepDiveLive(), deep: false } as Record<OfferKey, boolean>;
  if (process.env.STRIPE_SECRET_KEY) {
    try { out.deep = await priceMatches(MONTHLY.lookupKey, MONTHLY.price, MONTHLY.interval); } catch { out.deep = false; }
  }
  return out;
}
