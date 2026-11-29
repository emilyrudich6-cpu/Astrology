import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";
import { startPodcastCheckout } from "@/lib/podcast";

/** Order the $25 podcast for a completed Synastry chart (holds one of the 15 spots, then opens Stripe Checkout) */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { readingId, phone, consent } = await req.json().catch(() => ({}));
  const r = await startPodcastCheckout(user, String(readingId ?? ""), String(phone ?? ""), consent === true);
  return "url" in r ? NextResponse.json({ url: r.url }) : NextResponse.json({ error: r.error }, { status: r.status });
}
