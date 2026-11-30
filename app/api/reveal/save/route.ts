import { NextResponse } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { reveal, readToken, toPeople, storedReveal } from "@/lib/first-connection";

/** Save a First Connection to the signed-in account (after signup or sign-in). Recalculated here, never trusted from
 *  the browser. One per account: an account that already has one keeps it. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { token } = await req.json().catch(() => ({}));
  const input = readToken(token);
  if (!input) return NextResponse.json({ error: "That reveal couldn't be found. Try it again." }, { status: 400 });
  const db = supabaseAdmin();
  const { data: existing } = await db.from("first_reveals").select("result").eq("user_id", user.id).maybeSingle();
  if (existing) return NextResponse.json({ ok: true, already: true, url: "/reveal" });
  const r = reveal(input);
  const p = toPeople(input);
  if (!r || "error" in r || "error" in p) return NextResponse.json({ error: "That reveal couldn't be saved. Try it again." }, { status: 400 });
  // Carry the guest's own chart into a new account that doesn't have one yet
  const { data: prof } = await db.from("profiles").select("birth_date").eq("id", user.id).maybeSingle();
  if (prof && !prof.birth_date) {
    const { name: _n, ...mine } = p.myRow;
    await db.from("profiles").update({ ...mine, ...(p.myRow.name && p.myRow.name !== "You" ? { name: p.myRow.name } : {}) }).eq("id", user.id);
  }
  const { data: person } = await db.from("people").insert({ user_id: user.id, relationship: r.relationship, purchased: false, ...p.theirRow }).select("id").single();
  const { error } = await db.from("first_reveals").insert({ user_id: user.id, person_id: person?.id ?? null, relationship: r.relationship, result: storedReveal(r, p.myRow, person?.id ?? null) });
  if (error) return NextResponse.json({ ok: true, already: true, url: "/reveal" }); // a second tab got there first
  return NextResponse.json({ ok: true, url: "/reveal" });
}
