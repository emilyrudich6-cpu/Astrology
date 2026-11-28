// The public Full Synastry example: Mara & Theo (fictional people, fictional charts), written once by the same
// report generator customers get, then saved so every visitor sees the identical report.
import { cached, store } from "./free-ai";
import { synastryDocReading, SynastryDoc } from "./synastry-doc";

export const MARA = { name: "Mara", date: "1993-04-17", time: "21:15", timezone: "America/Los_Angeles", latitude: 45.5152, longitude: -122.6784, place: "Portland" };
export const THEO = { name: "Theo", date: "1991-10-02", time: "07:40", timezone: "America/Chicago", latitude: 41.8781, longitude: -87.6298, place: "Chicago" };
const KEY = "example-synastry-v1", LOCK = "example-synastry-lock";

export async function exampleDoc(): Promise<SynastryDoc | null> {
  try { const v = await cached(KEY); return v ? JSON.parse(v) as SynastryDoc : null; } catch { return null; }
}

/** Write the example once. A lock keeps two visitors from starting it at the same time (it expires after 10 minutes). */
export async function ensureExample(): Promise<"ready" | "started" | "busy"> {
  if (await exampleDoc()) return "ready";
  const lock = Number(await cached(LOCK).catch(() => null)) || 0;
  if (Date.now() - lock < 600_000) return "busy";
  await store(LOCK, String(Date.now()));
  const out = await synastryDocReading(MARA, THEO, "partner", new Date());
  await store(KEY, out.body);
  return "started";
}
