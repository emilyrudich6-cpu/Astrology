import { NextResponse } from "next/server";
import { currentUser, isAdmin } from "@/lib/supabase";
import { attachPodcastAudio } from "@/lib/podcast";

/** Admin: attach a finished podcast file to a paid order and send its one audio-ready text */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || !isAdmin(user.email)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { orderId, audioUrl } = await req.json().catch(() => ({}));
  const r = await attachPodcastAudio(String(orderId ?? ""), String(audioUrl ?? ""));
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
