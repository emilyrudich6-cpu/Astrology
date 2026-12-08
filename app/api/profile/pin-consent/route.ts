import { NextResponse } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";

// Saves the "can friends pin me?" choice. Only the signed-in account can change its own value.
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const value = body?.pin_consent;
  if (value !== "off" && value !== "friends") return NextResponse.json({ error: "Choose one of the options." }, { status: 400 });
  const { error } = await supabaseAdmin().from("profiles").update({ pin_consent: value }).eq("id", user.id);
  if (error) return NextResponse.json({ error: "Couldn't save that. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
