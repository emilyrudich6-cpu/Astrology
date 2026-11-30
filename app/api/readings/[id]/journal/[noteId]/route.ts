import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";
import { journalAccess, updateNote, deleteNote } from "@/lib/synastry-journal";

export const runtime = "nodejs";
const noStore = { "cache-control": "private, no-store" };
type P = { params: Promise<{ id: string; noteId: string }> };

/** Edit a note (its revision goes up, and a reflection that used it is cleared) */
export async function PATCH(req: Request, { params }: P) {
  const user = await currentUser();
  const { id, noteId } = await params;
  const acc = await journalAccess(user?.id, id);
  if (!acc.ok) return NextResponse.json({ error: acc.error }, { status: acc.status, headers: noStore });
  const r = await updateNote(user!.id, id, noteId, await req.json().catch(() => ({})));
  return NextResponse.json("error" in r ? { error: r.error } : r, { status: "error" in r ? r.status : 200, headers: noStore });
}

/** Delete a note (a reflection that used it is cleared) */
export async function DELETE(_req: Request, { params }: P) {
  const user = await currentUser();
  const { id, noteId } = await params;
  const acc = await journalAccess(user?.id, id);
  if (!acc.ok) return NextResponse.json({ error: acc.error }, { status: acc.status, headers: noStore });
  const r = await deleteNote(user!.id, id, noteId);
  return NextResponse.json("error" in r ? { error: r.error } : r, { status: "error" in r ? r.status : 200, headers: noStore });
}
