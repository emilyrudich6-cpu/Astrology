// Upcoming Transits preview for Deep Dive owners: one personal takeaway about an area of life they may be growing
// in over the next 12 months, from Jupiter's transits to their own chart, with a link to that part of their Deep Dive.
import { natalChart, BirthData } from "./engine/natal";
import { transitTimeline, HOUSE_THEMES } from "./engine/transits";
import { lonOf, houseOf } from "./engine/core";
import { AREA } from "./month-ahead";

export interface GrowthPreview { area: string; takeaway: string; when: string; anchor: string }

const month = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const VERB: Record<string, string> = { conjunction: "meets", trine: "flows with", sextile: "opens a door to", opposition: "faces", square: "pushes" };
const HOW: Record<string, string> = {
  conjunction: "Expect this to feel like a fresh, expansive chapter.", trine: "Growth here should come easily, so say yes to it.",
  sextile: "It's an opening: it counts if you act on it.", opposition: "Someone else may be the one who shows you how to grow here.",
  square: "Growth comes with some stretching, and it's worth it.",
};

export function growthPreview(b: BirthData, now = new Date()): GrowthPreview | null {
  try {
    const c = natalChart(b);
    const end = new Date(now.getTime() + 365 * 864e5);
    const reliable = (n: string) => c.birth.timeKnown || !["Moon", "Ascendant", "Midheaven"].includes(n);
    const pick = transitTimeline(c, now, end, { bodies: ["Jupiter"] })
      .filter(e => reliable(e.natal) && AREA[e.natal])
      // the easy, expansive contacts first, then the heaviest
      .sort((x, y) => (["conjunction", "trine", "sextile"].includes(y.aspect) ? 1 : 0) - (["conjunction", "trine", "sextile"].includes(x.aspect) ? 1 : 0) || y.weight - x.weight)[0];
    if (pick) {
      const from = pick.passes[0].start, to = pick.passes[pick.passes.length - 1].end;
      const when = month(from) === month(to) ? month(from) : `${month(from)} to ${month(to)}`;
      const area = AREA[pick.natal];
      if (pick.natal === "Jupiter" && pick.aspect === "conjunction") return {
        area: "A new 12-year growth cycle", when, anchor: "dd-planet-jupiter",
        takeaway: `Your Jupiter return (${when}): a new 12-year cycle of growth begins. What you start or commit to around then tends to keep growing for years.`,
      };
      return {
        area, when,
        takeaway: `Jupiter ${VERB[pick.aspect] ?? "touches"} your ${pick.natal} (${when}): you may be growing in ${area.toLowerCase()}. ${HOW[pick.aspect] ?? ""}`.trim(),
        anchor: ["Ascendant", "Midheaven"].includes(pick.natal) ? "dd-angles" : `dd-planet-${pick.natal.split(" ")[0].toLowerCase()}`,
      };
    }
    // No Jupiter contact this year: the house Jupiter moves through (needs a birth time)
    if (!c.houseCusps) return null;
    const h = houseOf(lonOf("Jupiter", now), c.houseCusps.map(x => x.lon));
    return { area: HOUSE_THEMES[h], when: "this year", anchor: "dd-houses",
      takeaway: `Jupiter is moving through your ${h}${["th", "st", "nd", "rd"][(h % 100 > 10 && h % 100 < 14) ? 0 : h % 10] ?? "th"} house this year: you may be growing in ${HOUSE_THEMES[h]}.` };
  } catch { return null; }
}
