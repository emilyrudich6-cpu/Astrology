import Link from "next/link";
import type { Metadata } from "next";
import { BRAND, TIERS, MONTHLY_TERMS } from "@/lib/config";
import { FREE_OFFERS, MONTHLY, viewerPrice } from "@/lib/offers";
import { currentUser } from "@/lib/supabase";

export const metadata: Metadata = { title: "Charts & Plans" };
// What each viewer can claim depends on their account (one free of each per account), so this is per request
export const dynamic = "force-dynamic";

export default async function Plans() {
  const user = await currentUser().catch(() => null);
  const view = { synastry: await viewerPrice("synastry", user?.id), deepdive: await viewerPrice("deepdive", user?.id) } as const;

  return (
    <section className="wrap block plans" aria-labelledby="plans-heading">
      <h1 id="plans-heading">Charts &amp; Plans</h1>
      <div className="plan-card">
        <h2>Free charts</h2>
        <ul className="plan-rows">
          {FREE_OFFERS.map(o => {
            const v = view[o.key as "synastry" | "deepdive"];
            const href = v.used ? "/dashboard" : `/login?next=${encodeURIComponent(o.path)}`;
            return (
              <li key={o.key}>
                <div className="plan-main">
                  <p className="plan-name">{o.label}</p>
                  <p className="plan-blurb">{o.blurb}{o.key === "synastry" && <> <Link href="/synastry?example=1#example">See an example</Link></>}{o.key === "deepdive" && <> <Link href="/deep-dive">See an example</Link></>}</p>
                </div>
                <p className="plan-price">{v.free ? <>Free</> : v.used ? <>Used</> : <>Free</>}{v.note && o.key !== "synastry" && <> <mark className="marker plan-promo">{v.note}</mark></>}</p>
                {v.used
                  ? <Link className="btn small" href={href}>{o.key === "deepdive" ? "Open my full natal chart" : "Open my chart comparison"}</Link>
                  : <Link className="btn small hot-pink" href={href}>{v.cta}</Link>}
              </li>
            );
          })}
        </ul>
      </div>
      <details className="plan-card plan-monthly plan-monthly-row">
        <summary>{MONTHLY.label}</summary>
        <div className="plan-main">
          <ul className="doc-list plan-perks">{TIERS.deep.perks.map(x => <li key={x}>{x}</li>)}</ul>
          <p className="hint">{MONTHLY_TERMS}</p>
        </div>
        <Link className="btn small hot-pink monthly-cta" href={`/login?next=${encodeURIComponent(MONTHLY.path)}`}>Join Vertex Point Monthly · {MONTHLY.priceLine}</Link>
      </details>
      <p className="hint" style={{ marginTop: 18 }}>Your birth chart is always free, no account needed: <Link href="/chart">get my free chart</Link>. {BRAND.name} is for entertainment and self-reflection.</p>
    </section>
  );
}
