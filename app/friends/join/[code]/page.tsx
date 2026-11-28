import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, supabaseAdmin } from "@/lib/supabase";
import { areFriends } from "@/lib/friendships";
import { AcceptInvite } from "@/components/friends/FriendControls";

export const metadata: Metadata = { title: "Friend invite · Vertex Point", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A friend's invite link. Sign up or sign in, add your own birth details once, then come back here to accept. */
export default async function JoinFriend({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const here = `/friends/join/${encodeURIComponent(code)}`;
  const db = supabaseAdmin();
  const { data: inviter } = /^[A-Z2-9]{6,12}$/i.test(code)
    ? await db.from("profiles").select("id,name").eq("invite_code", code.toUpperCase()).maybeSingle() : { data: null };
  const who = inviter?.name || "Your friend";
  const user = await currentUser();
  if (inviter && !user) redirect(`/login?next=${encodeURIComponent(here)}`);
  const { data: me } = user ? await db.from("profiles").select("birth_date").eq("id", user.id).maybeSingle() : { data: null };
  if (inviter && user && !me?.birth_date) redirect(`/onboarding?next=${encodeURIComponent(here)}`);
  const already = inviter && user ? await areFriends(user.id, inviter.id) : false;
  return (
    <section className="narrow friends-page" style={{ padding: "40px 22px 90px", maxWidth: 560 }}>
      {!inviter ? (
        <><h1>This invite link isn&apos;t valid</h1><p>Ask your friend to send their link again. <Link href="/friends">Go to Friends</Link></p></>
      ) : inviter.id === user!.id ? (
        <><h1>That&apos;s your own invite</h1><p>Share it with a friend so they can add you. <Link href="/friends">Go to Friends</Link></p></>
      ) : already ? (
        <><h1>You and {who} are already friends</h1><p><Link className="btn" href="/friends">Go to Friends</Link></p></>
      ) : (
        <>
          <p className="friends-kicker">✦ Friend invite</p>
          <h1>{who} wants to be friends on Vertex Point</h1>
          <p>Being friends doesn&apos;t share anything by itself. Afterwards, you each choose whether the other can compare charts with you, and you can change that any time. Your birthday, birth time and birthplace are never shown to friends.</p>
          <AcceptInvite code={code} />
        </>
      )}
    </section>
  );
}
