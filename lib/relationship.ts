// The connection question every new synastry run asks AFTER the birth details are entered: five choices, in this order.
// Stored values: romantic | crush | friends | business | family. Older saved values still read and keep their labels.
export const CONNECTIONS = [
  { value: "romantic", label: "Romantic / dating", hint: "You're dating, or in a relationship together" },
  { value: "crush", label: "Crush / potential", hint: "Someone you like, or might get to know. Their side stays a possibility." },
  { value: "friends", label: "Friends", hint: "Friendship, rapport and the inside jokes you already share" },
  { value: "business", label: "Business partners", hint: "Work, projects, decisions and how you each handle them" },
  { value: "family", label: "Family", hint: "Relatives, roles and the way you show up for each other" },
] as const;
export type Connection = (typeof CONNECTIONS)[number]["value"];

/** Every value a stored or posted relationship may hold, mapped to one of the five choices. Old values keep their meaning. */
const CANONICAL: Record<string, Connection> = {
  romantic: "romantic", partner: "romantic", ex: "romantic",
  crush: "crush",
  friends: "friends", friend: "friends", platonic: "friends",
  business: "business", "business partner": "business", coworker: "business",
  family: "family",
};

/** Any stored or posted value → one of the five choices, or null (unknown values are never accepted) */
export function connectionOf(v: unknown): Connection | null {
  if (typeof v !== "string") return null;
  return CANONICAL[v.trim().toLowerCase()] ?? null;
}
export const isConnection = (v: unknown): boolean => connectionOf(v) !== null;

/** Romantic lens: attraction and pace. Crush counts too, framed as a possibility rather than a certainty. */
export const isRomanticLens = (v: unknown): boolean => {
  const c = connectionOf(v);
  return c === "romantic" || c === "crush";
};

// Labels for the new values. Old saved values keep the label they were saved with (Romantic or Platonic).
const NEW_LABEL: Record<string, string> = {
  romantic: "Romantic Synastry", crush: "Crush Synastry", friends: "Friends Synastry", business: "Business Synastry", family: "Family Synastry",
};

/** "Romantic Synastry", "Friends Synastry" and so on, shown above both names */
export function typeLabel(v: unknown): string {
  const raw = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (NEW_LABEL[raw]) return NEW_LABEL[raw];
  return isRomanticLens(v) ? "Romantic Synastry" : "Platonic Synastry";
}

/** How the reading should be framed for the writer, per connection. Old platonic values use the friends wording. */
export function toneFor(relationship: string): string {
  switch (connectionOf(relationship)) {
    case "romantic":
      return "This is a romantic connection: the two are dating or together. Use language about attraction, chemistry, closeness and how they are together, without assuming the relationship is settled.";
    case "crush":
      return "This is a crush, or someone the member is getting to know. Explore the possible chemistry, and never assume the feeling is mutual: describe the other person's side only as a possibility (\"might\", \"could\"), never a certainty. Keep flirty language light.";
    case "business":
      return "This is a working partnership. Focus on collaboration, decisions, how each person handles responsibility and their work styles. No romance, dating or attraction language.";
    case "family":
      return "This is a family connection. Focus on family dynamics, roles, loyalty, old patterns and how they support each other. No romance, dating, attraction or flirting language.";
    default:
      return "This is a platonic connection: friends or any non-romantic bond. Say \"you two\", and use examples that fit friends (hanging out, support, talking, old patterns, falling out and making up). No romance, dating or attraction language.";
  }
}

/** The readable name of a saved connection ("Friends", "Business partners"); old values map to their choice */
export function connectionLabel(v: unknown): string {
  const c = connectionOf(v);
  return CONNECTIONS.find(x => x.value === c)?.label ?? "";
}
