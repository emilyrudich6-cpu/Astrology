// Free First Connection: the saved result keeps both chart references, the mode and the orb.
// Fictional people only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/first-connection-save.ts
import { reveal, toPeople, storedReveal, type RevealResult } from "../lib/first-connection";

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
  ok(s.relationship === relationship && s.orbText === r.orbText && s.aspect === r.aspect, `${relationship}: keeps the mode, aspect and orb`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
