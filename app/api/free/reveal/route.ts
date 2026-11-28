import { NextResponse } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { reveal, saveToken } from "@/lib/first-connection";
import { allow, clientIp } from "@/lib/free-ai";
export const runtime = "nodejs";

/** First Connection · Free: works without an account. Returns the connection (never birth details) and a token to save it. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  let me: Record<string, unknown> = {};
  try { me = typeof body.me === "string" ? JSON.parse(body.me) : body.me ?? {}; } catch { me = {}; }
  const input = { me, them: body, relationship: String(body.relationship ?? "") };
  const user = await currentUser();
  if (user) {
    // One free reveal per account: an account that already has one sees it again
    const { data: saved } = await supabaseAdmin().from("first_reveals").select("result").eq("user_id", user.id).maybeSingle();
    if (saved) return NextResponse.json({ used: true, result: saved.result });
  } else if (!(await allow(clientIp(req)))) {
    return NextResponse.json({ error: "You've tried a lot of charts today. Come back tomorrow, or sign in to save one." }, { status: 429 });
  }
  const r = reveal(input);
  if (r && "error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  if (!r) return NextResponse.json({ none: true });
  return NextResponse.json({ result: r, token: saveToken(input), signedIn: !!user });
}
