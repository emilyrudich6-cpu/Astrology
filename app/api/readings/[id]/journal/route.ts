import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";
import { journalAccess, listNotes, createNote } from "@/lib/synastry-journal";

export const runtime = "nodejs";
const noStore = { "cache-control": "private, no-store" };

/** The author's private notes on one saved Synastry. Nobody else can list them. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const acc = await journalAccess(user?.id, id);
  if (!acc.ok) return NextResponse.json({ error: acc.error }, { status: acc.status, headers: noStore });
  return NextResponse.json({ notes: await listNotes(user!.id, id) }, { headers: noStore });
}

/** Save a note. Saving never starts a reflection; that only happens on "Update with my notes". */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const acc = await journalAccess(user?.id, id);
  if (!acc.ok) return NextResponse.json({ error: acc.error }, { status: acc.status, headers: noStore });
  const r = await createNote(user!.id, id, await req.json().catch(() => ({})));
  return NextResponse.json("error" in r ? { error: r.error } : r, { status: "error" in r ? r.status : 200, headers: noStore });
}
