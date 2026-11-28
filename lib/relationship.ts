// "Who is this to you?": the one question every synastry flow asks before a reading is written.
export const WHO = [
  { value: "friend", label: "Friend" },
  { value: "partner", label: "Partner" },
  { value: "family", label: "Family" },
] as const;
export type Who = (typeof WHO)[number]["value"];
export const isWho = (v: unknown): v is Who => WHO.some(w => w.value === v);

/** How the reading should be framed, for the writer. Older saved relationships (crush, ex, coworker…) map onto these. */
export function toneFor(relationship: string): string {
  if (["partner", "crush", "ex"].includes(relationship))
    return "This is a romantic relationship: frame everything around attraction, intimacy, dating, commitment and how they are as a couple, with romantic examples.";
  if (relationship === "family")
    return "This is a family relationship: frame everything around home, family roles, care, old patterns between relatives and growing up, with family examples. No romance or attraction language.";
  if (["business partner", "coworker"].includes(relationship))
    return "This is a working relationship: frame everything around collaboration, decisions, roles and working styles, with work examples. No romance language.";
  return "This is a friendship: frame everything around how they hang out, support each other, talk, laugh and fall out, with friendship examples. No romance or attraction language.";
}
