// Shared Fixed Star matching: same canonical star on both charts, alias handling, closest contact, unknown birth time.
// Fictional hits only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/shared-stars.ts
import { sharedFixedStars, type StarHit } from "../lib/shared-stars";
import { resolveStar } from "../lib/engine/stars";

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
const hit = (starId: string, on: string, orbDeg: number, star = starId): StarHit => ({ starId, star, on, orbDeg, orb: `${orbDeg.toFixed(2)}°` });

// Aliases resolve to one canonical id (spacing and case do not matter)
ok(resolveStar("Alpheratz")?.id === "alpheratz" && resolveStar("alpheratz")?.id === "alpheratz", "alias spellings resolve to one star");
ok(resolveStar("not a star") === null, "an unknown name is not a star");

// Both charts have a contact with Mirach, one with Hamal only on the first chart
const mine = { timeKnown: true, hits: [hit("mirach", "Venus", 0.8), hit("hamal", "Mars", 1.1)] };
const theirs = { timeKnown: true, hits: [hit("mirach", "Moon", 0.3, "Mirach"), hit("mirach", "Sun", 1.4)] };
const shared = sharedFixedStars(mine, theirs);
ok(shared.length === 1 && shared[0].starId === "mirach", "only the star both charts share is returned");
ok(shared[0].mine.on === "Venus" && shared[0].theirs.on === "Moon", "each side keeps its own point and orb");
ok(shared[0].theirs.orbDeg === 0.3, "the closest contact on each side is the one kept, not the first found");

// Two different stars: each keeps its own id, nothing is merged
const two = sharedFixedStars(
  { timeKnown: true, hits: [hit("hamal", "Sun", 0.2), hit("menkar", "Moon", 1.0)] },
  { timeKnown: true, hits: [hit("menkar", "Mars", 0.5), hit("hamal", "Venus", 1.9)] },
);
ok(two.length === 2 && new Set(two.map(s => s.starId)).size === 2, "different stars stay separate");
ok(two[0].starId === "menkar" && two[1].starId === "hamal", "ordered by combined orb: Menkar (1.0 + 0.5 = 1.5°) before Hamal (0.2 + 1.9 = 2.1°)");

// Unknown birth time: angle contacts are not eligible, so the star is not shared on them
const noTime = sharedFixedStars(
  { timeKnown: false, hits: [hit("mirach", "Ascendant", 0.1)] },
  { timeKnown: true, hits: [hit("mirach", "Sun", 0.4)] },
);
ok(noTime.length === 0, "an angle contact is ignored when the birth time is unknown");
const noTimePlanet = sharedFixedStars(
  { timeKnown: false, hits: [hit("mirach", "Sun", 0.6)] },
  { timeKnown: true, hits: [hit("mirach", "Sun", 0.4)] },
);
ok(noTimePlanet.length === 1, "a planet contact still counts without a birth time");

// No shared star at all
ok(sharedFixedStars({ timeKnown: true, hits: [hit("hamal", "Sun", 0.5)] }, { timeKnown: true, hits: [] }).length === 0, "no shared star when one chart has no contact");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
