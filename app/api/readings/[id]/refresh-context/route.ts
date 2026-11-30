import { NextResponse, after } from "next/server";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { compareAccess } from "@/lib/friendships";
import { resolveContexts, contextKey, writeSynastryFor, relationshipFor } from "@/lib/natal-context-server";

export const runtime = "nodejs";
export const maxDuration = 300; // the new interpretation is written right after this responds

const HOLD_MINUTES = 10; // a refresh that started this recently is still running

/** Refresh a saved Synastry's interpretation with the natal context permitted right now. Free: no purchase, no
 *  credit, no new reading. The saved report stays readable while it runs and is kept as it was if it fails.
 *  Repeat requests with the same pair, mode, chart inputs and context versions do nothing. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: r } = await db.from("readings").select("id,user_id,kind,friend_id,person_id,relationship,chart_key,body,delivered_at")
    .eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!r || r.kind !== "synastry" || !r.delivered_at || !r.body?.startsWith('{"v":"synastry')) return NextResponse.json({ error: "This chart can't be refreshed." }, { status: 404 });
  const { data: profile } = await db.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile?.birth_date) return NextResponse.json({ error: "Add your birth details first." }, { status: 400 });

  // Same access rules as opening it: a friend's chart only while they still allow the comparison
  let them: Parameters<typeof resolveContexts>[2];
  if (r.friend_id) {
    const access = await compareAccess(user.id, r.friend_id);
    if (!access.ok) return NextResponse.json({ error: "This comparison is closed right now." }, { status: 403 });
    them = { kind: "friend", profile: access.friend };
  } else {
    const { data: person } = await db.from("people").select("*").eq("id", r.person_id).maybeSingle();
    if (!person) return NextResponse.json({ error: "That saved chart was removed." }, { status: 404 });
    them = { kind: "person", person };
  }
  const doc = JSON.parse(r.body);
  const rel = relationshipFor(r, (them as any).person);
  const key = contextKey(r.chart_key, rel, await resolveContexts(r, profile, them));
  if (doc.ctxKey === key) return NextResponse.json({ ok: true, upToDate: true });

  // One refresh at a time per report: only the request that sets this marker writes (needs supabase/011)
  const since = new Date(Date.now() - HOLD_MINUTES * 60000).toISOString();
  const { data: claimed, error } = await db.from("readings").update({ refresh_started_at: new Date().toISOString() })
    .eq("id", id).or(`refresh_started_at.is.null,refresh_started_at.lt.${since}`).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Refreshing isn't switched on yet." }, { status: 503 });
  if (!claimed) return NextResponse.json({ ok: true, refreshing: true });

  after(async () => {
    try {
      const { out, ctxKey } = await writeSynastryFor(r, profile, new Date());
      if (!out.body?.trim()) throw new Error("empty refresh");
      // Swap in the new interpretation only now; the old one stayed readable the whole time
      await db.from("readings").update({ body: out.body, context_key: ctxKey, refresh_started_at: null }).eq("id", id);
    } catch (e) {
      console.error("synastry refresh failed", id, e);
      await db.from("readings").update({ refresh_started_at: null }).eq("id", id); // the saved report is unchanged
    }
  });
  return NextResponse.json({ ok: true, started: true });
}
