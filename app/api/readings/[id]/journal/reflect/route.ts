import { NextResponse, after } from "next/server";
import { currentUser } from "@/lib/supabase";
import { requestReflection } from "@/lib/synastry-journal";

export const runtime = "nodejs";
export const maxDuration = 120; // the reflection is written right after this responds

/** "Update with my notes": writes "What your notes bring into focus" once per set of notes. Free; the report and
 *  charts are never changed, and nothing is purchased. Repeat clicks return the same state. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const r = await requestReflection(user?.id ?? "", id, fn => after(fn));
  return NextResponse.json(r.error ? { error: r.error } : { state: r.state }, { status: r.status, headers: { "cache-control": "private, no-store" } });
}
