// "Run synastry with Emily": the creator's own chart as a preset second person.
// Her birth details live only in the EMILY_BIRTH environment variable (server-side; this repo is public), as JSON:
// {"date":"YYYY-MM-DD","time":"HH:mm","place":"…","latitude":…,"longitude":…,"timezone":"Area/City"}
// Nothing here is sent to the browser except the name and the chart positions the preview wheel draws.
import { natalChart, BirthData } from "./engine/natal";

export const EMILY_NAME = "Emily";

function emilyBirth(): Omit<BirthData, "name"> | null {
  try {
    const b = JSON.parse(process.env.EMILY_BIRTH ?? "");
    if (typeof b?.date !== "string" || typeof b?.timezone !== "string" || typeof b?.latitude !== "number" || typeof b?.longitude !== "number") return null;
    return { date: b.date, time: b.time ?? null, place: b.place, latitude: b.latitude, longitude: b.longitude, timezone: b.timezone };
  } catch { return null; }
}

/** Whether the preset is set up (the card and the shortcut only appear when it is) */
export const emilyReady = () => emilyBirth() !== null;

/** What the chart wheel needs to draw her chart, and nothing else */
export function emilyPreview() {
  const b = emilyBirth();
  if (!b) return null;
  const c = natalChart({ name: EMILY_NAME, ...b });
  return {
    planets: c.planets.map(p => ({ name: p.name, lon: p.lon, retrograde: p.retrograde })),
    cusps: c.houseCusps?.map(h => h.lon) ?? null,
    asc: c.angles?.[0].lon ?? null,
    aspects: c.aspects,
  };
}

/** The row saved in "people" for a reading with Emily (server-side only) */
export function emilyPersonRow() {
  const b = emilyBirth();
  if (!b) return null;
  return { name: EMILY_NAME, relationship: "friend", birth_date: b.date, birth_time: b.time, birth_place: b.place ?? null, latitude: b.latitude, longitude: b.longitude, timezone: b.timezone };
}

/** True when a saved person is the Emily preset, so the reading never prints her birth date, time or place */
export function isEmily(p: { birth_date?: string | null; birth_time?: string | null; latitude?: number | null; longitude?: number | null }) {
  const b = emilyBirth();
  return !!b && p.birth_date === b.date && (p.birth_time ?? null) === (b.time ?? null)
    && Math.abs((p.latitude ?? 999) - b.latitude) < 1e-6 && Math.abs((p.longitude ?? 999) - b.longitude) < 1e-6;
}

/** The founder preview on /synastry keeps her name private too: she appears as "the founder" */
export const FOUNDER_NAME = "the founder";
export function founderBirth(): BirthData | null {
  const b = emilyBirth();
  return b ? { name: FOUNDER_NAME, ...b } : null;
}
