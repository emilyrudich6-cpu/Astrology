import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";
import { acceptInvite, updateSettings, endFriendship, openFriendReading, areFriends } from "@/lib/friendships";

export const maxDuration = 300; // a new friend reading is written right after this responds

/** Friends: accept an invite, change what a friend may do with your chart, end a friendship, or open your reading together */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const friendId = typeof body.friendId === "string" ? body.friendId : "";
  switch (body.action) {
    case "accept": {
      const r = await acceptInvite(user.id, String(body.code ?? ""));
      return NextResponse.json(r.ok ? { ok: true, url: "/friends" } : { error: r.error }, { status: r.ok ? 200 : 400 });
    }
    case "settings": {
      const ok = await updateSettings(user.id, friendId, { compare_allowed: body.compare_allowed, share_today: body.share_today });
      return NextResponse.json(ok ? { ok: true } : { error: "You're not friends with this person." }, { status: ok ? 200 : 404 });
    }
    case "remove": {
      if (!(await areFriends(user.id, friendId))) return NextResponse.json({ error: "You're not friends with this person." }, { status: 404 });
      await endFriendship(user.id, friendId);
      return NextResponse.json({ ok: true });
    }
    case "synastry": {
      const r = await openFriendReading(user.id, friendId, String(body.relationship ?? ""));
      return NextResponse.json(r.ok ? { ok: true, url: `/friends/${friendId}?reading=${r.readingId}` } : { error: r.error }, { status: r.ok ? 200 : r.status });
    }
    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
}
