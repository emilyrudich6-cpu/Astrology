// On the Deep Dive results page: "Compare with a friend", then the purple "Run synastry with Emily" card.
// The card only gets the chart positions for the wheel; Emily's birth details stay on the server.
import Link from "next/link";
import ChartWheel from "@/components/ChartWheel";
import { emilyPreview, EMILY_NAME } from "@/lib/emily";

export function CompareWithFriend() {
  return (
    <section className="doc-section compare-friend no-print">
      <h3>Compare with a friend</h3>
      <p>Put your chart next to someone else's: attraction, communication, friction and the dates your timelines line up.</p>
      <Link className="btn ghost small" href="/buy/synastry">Compare our charts</Link>
    </section>
  );
}

export default function EmilyCard() {
  const c = emilyPreview();
  if (!c) return null;
  return (
    <aside className="emily-card no-print" aria-labelledby="emily-card-h">
      <div className="emily-wheel">
        <ChartWheel label={`${EMILY_NAME}'s birth chart`} planets={c.planets} cusps={c.cusps} asc={c.asc} aspects={c.aspects} />
      </div>
      <div className="emily-copy">
        <h3 id="emily-card-h">In case you like me</h3>
        <p>I already put my chart in. Let’s see if we’d get along.</p>
        <Link className="btn emily-btn" href="/buy/synastry?with=emily">Run synastry with {EMILY_NAME}</Link>
      </div>
    </aside>
  );
}
