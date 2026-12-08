// Free First Connection: the saved result keeps both chart references, the mode and the orb.
// Fictional people only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/first-connection-save.ts
import { reveal, toPeople, storedReveal, type RevealResult } from "../lib/first-connection";
import { connectionOf, typeLabel } from "../lib/relationship";

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };

const place = { timezone: "America/Denver", latitude: 39.74, longitude: -104.99, birth_place: "Denver" };
const NOVA = { name: "Nova", birth_date: "1990-06-12", birth_time: "08:15", ...place };
const JULES = { name: "Jules", birth_date: "1992-11-03", birth_time: "19:40", timezone: "America/Chicago", latitude: 41.88, longitude: -87.63, birth_place: "Chicago" };

for (const relationship of ["platonic", "romantic"]) {
  const input = { me: NOVA, them: JULES, relationship };
  const r = reveal(input) as RevealResult;
  ok(r && !("error" in r), `${relationship}: a connection is found`);
  ok(r.you === "Nova" && r.them === "Jules", `${relationship}: the names are the two people compared, never a default "You" or the account owner`);
  const p = toPeople(input) as any;
  ok(p.myRow.name === "Nova" && p.theirRow.name === "Jules", `${relationship}: each side keeps its own chart details`);
  const s = storedReveal(r, p.myRow, "11111111-2222-3333-4444-555555555555") as any;
  ok(s.refs.you.name === "Nova" && s.refs.you.birth_date === "1990-06-12", `${relationship}: the saved result references Nova's chart`);
  ok(s.refs.them_person_id === "11111111-2222-3333-4444-555555555555", `${relationship}: and Jules's saved person`);
  // New saves store the five-choice value ("platonic" becomes "friends"); the aspect and orb are kept as they were
  ok(s.relationship === connectionOf(relationship), `${relationship}: saves as "${connectionOf(relationship)}"`);
  ok(s.orbText === r.orbText && s.aspect === r.aspect, `${relationship}: keeps the aspect and orb`);
  ok(typeLabel(s.relationship) === (relationship === "platonic" ? "Friends Synastry" : "Romantic Synastry"), `${relationship}: reopens with the matching label`);
  // Older saves hold "platonic" and must still reopen as Platonic with the same aspect and orb
  const old = { ...s, relationship: "platonic" };
  ok(typeLabel(old.relationship) === "Platonic Synastry" && old.aspect === r.aspect && old.orbText === r.orbText, `${relationship}: an older platonic save reopens as Platonic with its aspect and orb`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
