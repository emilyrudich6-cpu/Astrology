import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";
import { setPref } from "@/lib/chart-people";

/** Pin to top, unpin, hide from the dashboard, or restore a person in My Charts. Only changes this viewer's view. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const r = await setPref(user.id, body.key, body.action);
  return NextResponse.json(r.error ? { error: r.error } : { ok: true }, { status: r.status });
}
