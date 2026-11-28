import { NextResponse } from "next/server";
import { currentUser, isAdmin } from "@/lib/supabase";
import { ensureTransits } from "@/lib/compat";

export const maxDuration = 300; // the reading is written right after this responds

/** Upcoming Transits is its own purchase (not part of the membership). Kept for admin testing only. */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isAdmin(user.email)) return NextResponse.json({ error: "Upcoming Transits is its own reading. Get it from Readings & Plans." }, { status: 403 });
  const r = await ensureTransits(user.id);
  return NextResponse.json(r.ok ? r : { error: r.error }, { status: r.ok ? 200 : r.status });
}
