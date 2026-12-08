// Birth Moon phase artwork for the Deep Dive. Keys are the names lib/engine/natal.ts gives each 45° bin.
// Images are the eight Lunar Guide illustrations in /public/art/moon (the labels were cropped out).
export const MOON_PHASE_ART: Record<string, { src: string; name: string; question: string }> = {
  "New Moon": { src: "/art/moon/new-moon.png", name: "New Moon", question: "What keeps coming to mind when I let myself daydream?" },
  "Crescent": { src: "/art/moon/waxing-crescent.png", name: "Waxing Crescent", question: "What is one small experiment I could try today?" },
  "First Quarter": { src: "/art/moon/first-quarter.png", name: "First Quarter", question: "Which decision would move my idea forward?" },
  "Gibbous": { src: "/art/moon/waxing-gibbous.png", name: "Waxing Gibbous", question: "Which detail deserves one more pass, and what is already ready?" },
  "Full Moon": { src: "/art/moon/full-moon.png", name: "Full Moon", question: "What can I see clearly now that I couldn’t see before?" },
  "Disseminating": { src: "/art/moon/waning-gibbous.png", name: "Waning Gibbous", question: "What did I learn that someone else could use?" },
  "Last Quarter": { src: "/art/moon/last-quarter.png", name: "Last Quarter", question: "What would I do differently with what I know now?" },
  "Balsamic": { src: "/art/moon/waning-crescent.png", name: "Waning Crescent", question: "What am I ready to set down before I begin again?" },
};

// Same 45° bins as lib/engine/natal.ts moonPhase(), so the artwork matches the phase the Deep Dive names.
const BINS = ["New Moon", "Crescent", "First Quarter", "Gibbous", "Full Moon", "Disseminating", "Last Quarter", "Balsamic"];
/** The illustration for a birth Moon from the Sun and Moon longitudes saved in a Deep Dive. */
export function birthMoonArt(sunLon: number | undefined, moonLon: number | undefined) {
  if (sunLon == null || moonLon == null) return null;
  const e = ((moonLon - sunLon) % 360 + 360) % 360;
  return MOON_PHASE_ART[BINS[Math.floor(e / 45)]] ?? null;
}
