// "Hear your chart as a podcast" on a completed Synastry chart. Shows the buyer's audio when it's ready; otherwise the
// offer, only when every piece is configured (podcastReady). The chart itself stays available on its own either way.
import { PODCAST, podcastReady, spotsLeft, spotsLabel, orderFor } from "@/lib/podcast";
import PodcastOrder from "./PodcastOrder";

export default async function PodcastSection({ userId, readingId }: { userId: string; readingId: string }) {
  const order = await orderFor(userId, readingId).catch(() => null);
  if (order?.status === "paid") return (
    <section className="panel podcast-card" id="podcast">
      <h2>Your chart as a podcast</h2>
      {order.audio_url ? <audio controls preload="none" src={order.audio_url} style={{ width: "100%" }} />
        : <p>Your podcast is being made. We&apos;ll text you when it&apos;s ready.</p>}
    </section>
  );
  if (!(await podcastReady().catch(() => false))) return null;
  const left = await spotsLeft();
  return (
    <section className="panel podcast-card" id="podcast">
      <h2>Hear your chart as a podcast</h2>
      <p>Get a personalized, podcast-style explanation of your chart. We&apos;ll text you when it&apos;s ready.</p>
      <p className="podcast-spots">{spotsLabel(left)}</p>
      {left > 0 && !order && <PodcastOrder readingId={readingId} cta={PODCAST.cta} />}
      {left > 0 && !order && <p className="hint">Emily explains your chart comparison in her own voice. Delivered within 7 days.</p>}
      {order?.status === "reserved" && <p className="hint">Your checkout is open. If you left it, it frees up again in about half an hour.</p>}
    </section>
  );
}
