import FullChartView from "./FullChartView";
import SynastryView from "./SynastryView";
import type { StarOverlay } from "@/lib/shared-stars-server";

/** Readings stored as a JSON document ({"v": ...}) render with their own layout. */
export default function ReadingBody({ body, children, stars }: { body: string; children?: React.ReactNode; stars?: StarOverlay | null }) {
  let doc: any;
  try { doc = JSON.parse(body); } catch { return <p className="narrow">This chart couldn't be displayed.</p>; }
  if (doc?.v === "fullchart1") return <FullChartView doc={doc}>{children}</FullChartView>;
  if (doc?.v === "synastry1") return <SynastryView doc={doc} stars={stars} />;
  return <p className="narrow">This chart couldn't be displayed.</p>;
}
