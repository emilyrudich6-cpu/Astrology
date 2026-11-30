import { redirect } from "next/navigation";
import BirthForm from "@/components/BirthForm";
import OfferSummary from "@/components/OfferSummary";
import { offerForNext, offer, viewerPrice } from "@/lib/offers";
import { BLACK_FRIDAY } from "@/lib/promo";
import { currentUser, supabaseAdmin } from "@/lib/supabase";

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const n = (await searchParams).next;
  const next = n && n.startsWith("/") && !n.startsWith("//") ? n : "";
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/onboarding${next ? `?next=${encodeURIComponent(next)}` : ""}`)}`);
  const { data: p } = await supabaseAdmin().from("profiles").select("*").eq("id", user.id).maybeSingle();
  const found = offerForNext(next);
  // Same rule as every price on the site: before sign-in the regular price with the account-required note;
  // once signed in, Free only if this account can still claim it
  const v = found && (found.key === "synastry" || found.key === "deepdive") ? await viewerPrice(found.key, user.id) : null;
  const o = found && v ? { ...offer(found.key), priceLine: v.free ? "Free" : v.note ? `${offer(found.key).price} · ${v.note}` : offer(found.key).price, cta: v.cta } : found;
  return (
    <section className="narrow" style={{ padding: "32px 24px 96px", maxWidth: 560 }}>
      <h1 style={{ fontSize: "var(--step-3)" }}>{p?.birth_date ? "Your birth details" : "Let's find your chart"}</h1>
      {o && <OfferSummary offer={o} step={o.priceLine === "Free" ? (o.key === "synastry" ? `Next: their details. Your first Full Synastry is free through ${BLACK_FRIDAY.endsLabel}, no card needed.` : "Next: claim it. No card needed.") : "Next: checkout. Your free birth chart comes with your account."} />}
      <p className="hint">Use the time on your birth certificate if you can. Your free chart is written from these details, so double-check them.</p>
      <BirthForm endpoint="/api/profile" submitLabel={p?.birth_date ? "Save details" : "Write my free chart"} initial={p ?? undefined} extra={next ? { next } : undefined} />
    </section>
  );
}
