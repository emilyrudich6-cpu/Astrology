// First Connection · Free: compare two charts and reveal one real connection. Guests can try it without an account;
// saving it needs one. The guest's inputs travel to signup only as a signed token kept on their own device.
import { createHmac, timingSafeEqual } from "crypto";
import { parseBirth } from "./validate";
import { firstConnection, Person } from "./destiny";
import { connectionOf, isRomanticLens } from "./relationship";

const secret = () => process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "vertex-point";
const sign = (s: string) => createHmac("sha256", secret()).update(s).digest("base64url");

export interface RevealInput { me: Record<string, unknown>; them: Record<string, unknown>; relationship: string }
export interface RevealResult { you: string; them: string; aspect: string; yourPoint: string; theirPoint: string; orbText: string; line: string; relationship: string; approximate: boolean }

export function toPeople(input: RevealInput): { me: Person; them: Person; theirRow: any; myRow: any } | { error: string } {
  const a = parseBirth({ name: "You", ...input.me }), b = parseBirth(input.them);
  if (!a.ok) return { error: `Your details: ${a.error}` };
  if (!b.ok) return { error: `Their details: ${b.error}` };
  const P = (v: any): Person => ({ name: v.name, birth: { name: v.name, date: v.birth_date, time: v.birth_time || null, timezone: v.timezone, latitude: v.latitude, longitude: v.longitude, place: v.birth_place } });
  return { me: P(a.value), them: P(b.value), myRow: a.value, theirRow: b.value };
}

export function reveal(input: RevealInput): RevealResult | null | { error: string } {
  if (!connectionOf(input.relationship)) return { error: "Choose what kind of connection this is first." };
  const p = toPeople(input);
  if ("error" in p) return p;
  return revealBetween(p.me, p.them, input.relationship);
}

/** The same one-connection reveal for two charts already on file (Friends: a free peek with a friend who opted in).
 *  Returns only the connection, never birth details. */
export function revealBetween(me: Person, them: Person, relationship: string): RevealResult | null {
  const c = firstConnection(me, them);
  if (!c) return null;
  // The chosen connection shapes the interpretation: a romantic lens for dating and crush, a working or family lens otherwise
  const easy = ["trine", "sextile"].includes(c.aspect) || (c.aspect === "conjunct" && !["Mars", "Saturn", "Pluto", "Uranus"].includes(c.you) && !["Mars", "Saturn", "Pluto", "Uranus"].includes(c.them));
  const type = connectionOf(relationship) ?? "friends";
  const close = isRomanticLens(type)
    ? (easy ? " Romantically, it's part of the natural pull between you." : " Romantically, it's a spark that can feel like friction, and it keeps things interesting.")
    : type === "business"
      ? (easy ? " At work, it's an easy rhythm you can count on." : " At work, it's where you learn to split decisions and give each other room.")
      : type === "family"
        ? (easy ? " In your family, it's an easy thread you can count on." : " In your family, it's where you learn to give each other room.")
        : (easy ? " For you two, as friends, it's an easy thread you can count on." : " For you two, as friends, it's where you learn to give each other room.");
  return { you: me.name, them: them.name, aspect: c.aspect, yourPoint: c.you, theirPoint: c.them, orbText: c.orbText, line: c.line + close,
    relationship: type, approximate: !me.birth.time || !them.birth.time };
}

/** What's stored for a saved First Connection: the result plus both chart references (the account's own "you" chart
 *  details and the saved person's id), so it can be reopened under that comparison in My Charts. */
export function storedReveal(r: RevealResult, myRow: Record<string, any>, themPersonId: string | null) {
  return { ...r, refs: { you: { ...myRow }, them_person_id: themPersonId } };
}

/** A tamper-proof token holding the guest's inputs, so the same reveal can be saved after signup */
export function saveToken(input: RevealInput) {
  const body = Buffer.from(JSON.stringify(input)).toString("base64url");
  return `${body}.${sign(body)}`;
}
export function readToken(token: unknown): RevealInput | null {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const good = sign(body);
  if (sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()); } catch { return null; }
}
