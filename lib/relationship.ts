// The one connection-type question every synastry flow asks: Platonic or Romantic.
// Older saved choices (Friend, Family, Partner, crush, ex, coworker…) map onto these two.
export const WHO = [
  { value: "platonic", label: "Platonic", hint: "Friends, family, or any non-romantic connection" },
  { value: "romantic", label: "Romantic", hint: "A crush, someone you're dating, or a partner" },
] as const;
export type Who = (typeof WHO)[number]["value"];

const ROMANTIC = new Set(["romantic", "partner", "crush", "ex"]);
const KNOWN = new Set(["platonic", "romantic", "friend", "family", "partner", "crush", "ex", "business partner", "coworker"]);

/** Any stored or posted value → platonic | romantic (unknown values aren't accepted) */
export function normalizeWho(v: unknown): Who | null {
  if (typeof v !== "string" || !KNOWN.has(v)) return null;
  return ROMANTIC.has(v) ? "romantic" : "platonic";
}
export const isWho = (v: unknown): boolean => normalizeWho(v) !== null;

/** "Platonic Synastry" / "Romantic Synastry", shown above both names */
export const typeLabel = (v: unknown) => (normalizeWho(v) === "romantic" ? "Romantic Synastry" : "Platonic Synastry");

/** How the reading should be framed, for the writer */
export function toneFor(relationship: string): string {
  if (normalizeWho(relationship) === "romantic")
    return "This is a romantic connection. It could be a crush, someone new or an established partner, so use language that fits all of those: attraction, chemistry, closeness and how they are together, without assuming they're already a couple or that they aren't.";
  return "This is a platonic connection: friends, family or any non-romantic bond. Say \"you two\", and use examples that fit both friends and relatives (hanging out, support, talking, old patterns, falling out and making up). No romance, dating or attraction language.";
}
