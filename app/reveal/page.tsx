import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { viewerPrice } from "@/lib/offers";
import { typeLabel } from "@/lib/relationship";

export const metadata: Metadata = { title: "Your first connection · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

/** The account's saved First Connection: names and the contact only, no birth details */
export default async function Reveal() {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/reveal")}`);
  const { data } = await supabaseAdmin().from("first_reveals").select("result,person_id").eq("user_id", user.id).maybeSingle();
  const r = data?.result as any;
  const synView = await viewerPrice("synastry", user.id);
  return (
    <section className="narrow fc-page" style={{ padding: "36px 22px 90px", maxWidth: 560 }}>
      {!r ? (
        <><h1>No first connection yet</h1><p><Link className="btn" href="/synastry#first">Reveal my first connection · Free</Link></p></>
      ) : (
        <div className="fc-result">
          <p className="type-label">{typeLabel(r.relationship)}</p>
          <p className="fc-names">{r.you === "You" ? "You" : r.you} + {r.them}</p>
          <p className="fc-kicker">✦ Your first connection, saved</p>
          <h1 style={{ fontSize: "var(--step-2)" }}>{r.you === "You" ? "Your" : `${r.you}'s`} {r.yourPoint} {r.aspect} {r.them}&apos;s {r.theirPoint}</h1>
          <p className="fc-orb">Orb {r.orbText}</p>
          <p>{r.line}</p>
          <p><Link className="btn primary hot-pink" href={data?.person_id ? `/buy/synastry?friend=${data.person_id}` : "/buy/synastry"}>GET THE FULL TEA · {synView.priceLine}</Link></p>
          {synView.note && <p className="hint">{synView.note}. No card needed.</p>}
          <p className="hint">{r.them}&apos;s chart is saved privately to your account under <Link href="/friends#saved">Saved charts</Link>.</p>
        </div>
      )}
    </section>
  );
}
