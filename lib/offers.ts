// What's for sale, in one place: the Plans page, the sign-up summary and the buy pages all read this.
import { ONE_TIME, TIERS } from "./config";
import { priceMatches } from "./stripe";
import { LAUNCH_DEEPDIVE, freeDeepDiveLive, blackFridayLive, BLACK_FRIDAY, freeSynastryAvailable, freeDeepDiveAvailable } from "./promo";

export type OfferKey = "synastry" | "deepdive" | "yearahead" | "deep";
export interface Offer { key: OfferKey; label: string; price: string; priceLine: string; cta: string; blurb: string; path: string; lookupKey: string; interval: "month" | null }

const once = (k: "synastry" | "deepdive" | "yearahead", path: string, blurb: string): Offer =>
  ({ key: k, label: ONE_TIME[k].label, price: ONE_TIME[k].price, priceLine: ONE_TIME[k].price, cta: ONE_TIME[k].cta!, blurb, path, lookupKey: ONE_TIME[k].stripeLookupKey, interval: null });

/** The one-time readings, in the order they're shown, then the subscription */
export const OFFERS: Offer[] = [
  once("synastry", "/buy/synastry", "One time per pair, saved for good: both perspectives, easy dynamics, friction points, your strongest contacts and house overlays."),
  once("deepdive", "/buy/deepdive", "Your long personal report: the angles, every planet and house, the aspects, and a timeline of exact dates."),
  once("yearahead", "/buy/yearahead", "Your next 12 months: every major transit peak date, grouped into themes."),
  { key: "deep", label: TIERS.deep.label, price: TIERS.deep.price, priceLine: TIERS.deep.price.replace(" / ", "/"), cta: "Join monthly", path: "/dashboard?plan=deep",
    blurb: TIERS.deep.blurb, lookupKey: TIERS.deep.stripeLookupKey!, interval: "month" },
];
export const ONE_TIME_OFFERS = OFFERS.filter(o => o.interval === null);
export const MONTHLY = OFFERS.find(o => o.key === "deep")!;

export const offer = (k: OfferKey) => OFFERS.find(o => o.key === k)!;

/** The promo line shown beside an offer's regular price, using the same cutoff checkout uses (null when none) */
export function promoNote(k: OfferKey, now = new Date()): string | null {
  if (k === "deepdive" && freeDeepDiveLive(now)) return `Free through ${BLACK_FRIDAY.endsLabel}`;
  if (k === "synastry" && blackFridayLive(now)) return `Your first Full Synastry chart is free through ${BLACK_FRIDAY.endsLabel}`;
  return null;
}
/** The offer as it stands right now: the free Deep Dive shows as free with its claim button while the promo is on */
export function offerNow(o: Offer, now = new Date()): Offer {
  return o.key === "deepdive" && freeDeepDiveLive(now) ? { ...o, priceLine: "Free", cta: LAUNCH_DEEPDIVE.cta } : o;
}

export interface ViewerPrice { free: boolean; priceLine: string; note: string | null; cta: string; label: string }

/** What one viewer is offered right now, from the same server-side rules checkout uses:
 *  signed in → Free only if this account can still claim it, otherwise the regular price;
 *  signed out → the regular price, with the account-required promo note while the campaign runs. */
export async function viewerPrice(k: "synastry" | "deepdive", userId: string | null | undefined, now = new Date()): Promise<ViewerPrice> {
  const o = offer(k);
  const live = k === "deepdive" ? freeDeepDiveLive(now) : blackFridayLive(now);
  const free = !!userId && live && (k === "deepdive" ? await freeDeepDiveAvailable(userId) : await freeSynastryAvailable(userId));
  // Signed out during the campaign the Deep Dive is still claimable once they have an account, so it reads as a claim
  const cta = k === "deepdive" && (free || (!userId && live)) ? LAUNCH_DEEPDIVE.cta : o.cta;
  const note = !live ? null
    : !userId ? (k === "synastry" ? `First Full Synastry free through ${BLACK_FRIDAY.endsLabel} · account required` : `Free through ${BLACK_FRIDAY.endsLabel} · account required`)
    : free ? (k === "synastry" ? `Your first Full Synastry is free through ${BLACK_FRIDAY.endsLabel} · one per account` : `Free through ${BLACK_FRIDAY.endsLabel} · one per account`)
    : null; // already claimed: regular price, no promo line
  const priceLine = free ? "Free" : o.price;
  return { free, priceLine, note, cta, label: `${cta} · ${priceLine}` };
}

/** The offer a sign-in or sign-up is on its way to, from the "next" address */
export function offerForNext(next: string | null | undefined): Offer | null {
  if (!next) return null;
  let path = next.split("#")[0];
  // "/onboarding?next=/buy/synastry" is still on the way to that reading
  const inner = path.startsWith("/onboarding") ? new URLSearchParams(path.split("?")[1] ?? "").get("next") : null;
  if (inner) path = inner;
  const found = OFFERS.find(o => path === o.path || path.startsWith(o.path + "?") || (o.key === "deep" && /[?&]plan=deep\b/.test(path)));
  return found ? offerNow(found) : null;
}

/** An offer gets a buy button only when Stripe has its price and that price is the amount and billing
 *  interval shown on the site (the webhook and the return page can fulfil all of them). */
export async function availability(): Promise<Record<OfferKey, boolean>> {
  const out = { synastry: false, deepdive: false, yearahead: false, deep: false } as Record<OfferKey, boolean>;
  if (process.env.STRIPE_SECRET_KEY)
    await Promise.all(OFFERS.map(async o => { try { out[o.key] = await priceMatches(o.lookupKey, o.price, o.interval); } catch { out[o.key] = false; } }));
  if (freeDeepDiveLive()) out.deepdive = true; // the free claim needs no Stripe price
  return out;
}
