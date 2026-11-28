import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";
import { acceptInvite, updateSettings, endFriendship, areFriends } from "@/lib/friendships";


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
    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
}
