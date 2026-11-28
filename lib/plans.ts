// Which perks a member gets. Members billed on a legacy price (the original $18 "vp_monthly") keep their original
// perks: two personal insights and two included compatibility readings each month, plus $3.99 extras.
// Everyone on the current $9.99 plan gets the current perks. Checked against Stripe, remembered for 10 minutes.
import { stripe } from "./stripe";
import { TIERS, Tier } from "./config";

export const LEGACY_PERKS = { questionsPerMonth: 2, compatPerMonth: 2, extras: true };
const seen = new Map<string, { at: number; key: string | null }>();

/** The lookup key of the price a subscription is billed at (null if Stripe can't say) */
async function stripePriceKey(subscriptionId: string): Promise<string | null> {
  const hit = seen.get(subscriptionId);
  if (hit && Date.now() - hit.at < 600_000) return hit.key;
  try {
    const sub: any = await stripe().subscriptions.retrieve(subscriptionId);
    const key = sub.items?.data?.[0]?.price?.lookup_key ?? null;
    seen.set(subscriptionId, { at: Date.now(), key });
    return key;
  } catch { return null; }
}

export interface Perks { questionsPerMonth: number; compatPerMonth: number; extras: boolean; legacy: boolean }

/** `priceKey` can be passed in (tests, or when the caller already has it) */
export async function memberPerks(profile: { tier?: string | null; stripe_subscription_id?: string | null } | null, priceKey?: (id: string) => Promise<string | null>): Promise<Perks> {
  const t = TIERS[(profile?.tier ?? "free") as Tier] ?? TIERS.free;
  const base = { questionsPerMonth: t.questionsPerMonth, compatPerMonth: t.compatPerMonth, extras: false, legacy: false };
  if (profile?.tier !== "deep" || !profile.stripe_subscription_id || (!priceKey && !process.env.STRIPE_SECRET_KEY)) return base;
  const key = await (priceKey ?? stripePriceKey)(profile.stripe_subscription_id);
  return key && TIERS.deep.legacyLookupKeys?.includes(key) ? { ...LEGACY_PERKS, legacy: true } : base;
}
