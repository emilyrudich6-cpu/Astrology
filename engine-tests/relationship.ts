// Five-choice connection: order, legacy values, labels, romantic lens and per-connection tone.
// Run: READINGS_DRY_RUN=1 npx tsx engine-tests/relationship.ts
import { CONNECTIONS, connectionOf, isConnection, isRomanticLens, typeLabel, toneFor } from "../lib/relationship";

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };

// The sheet shows exactly these five, in this order
ok(CONNECTIONS.map(c => c.value).join(",") === "romantic,crush,friends,business,family", "five choices in the spec order");
ok(CONNECTIONS.map(c => c.label).join("|") === "Romantic / dating|Crush / potential|Friends|Business partners|Family", "five choice labels match the spec");

// New values map to themselves; legacy values keep their meaning
ok(connectionOf("romantic") === "romantic" && connectionOf("crush") === "crush" && connectionOf("friends") === "friends", "new values map to themselves");
ok(connectionOf("business") === "business" && connectionOf("family") === "family", "business and family map to themselves");
ok(connectionOf("platonic") === "friends" && connectionOf("friend") === "friends", "legacy platonic and friend become Friends");
ok(connectionOf("partner") === "romantic" && connectionOf("ex") === "romantic", "legacy partner and ex become romantic");
ok(connectionOf("business partner") === "business" && connectionOf("coworker") === "business", "legacy business partner and coworker become business");
ok(connectionOf(" Family ") === "family" && connectionOf("FRIENDS") === "friends", "case and spacing are ignored");
ok(connectionOf("") === null && connectionOf("stranger") === null && connectionOf(null) === null && connectionOf(3) === null, "unknown values are never accepted");
ok(isConnection("business") && !isConnection("platonic-ish"), "isConnection rejects unknown values");

// Romantic lens: dating and crush, never friends, business or family
ok(isRomanticLens("romantic") && isRomanticLens("crush") && isRomanticLens("partner"), "romantic, crush and partner use the romantic lens");
ok(!isRomanticLens("business partner") && !isRomanticLens("business") && !isRomanticLens("family") && !isRomanticLens("friends"), "business partner is not romantic: the old regex matched 'partner'");

// Labels: new values get their own; old values keep their original labels
ok(typeLabel("romantic") === "Romantic Synastry" && typeLabel("partner") === "Romantic Synastry", "romantic labels");
ok(typeLabel("crush") === "Crush Synastry" && typeLabel("friends") === "Friends Synastry", "crush and friends labels");
ok(typeLabel("business") === "Business Synastry" && typeLabel("family") === "Family Synastry", "business and family labels");
ok(typeLabel("platonic") === "Platonic Synastry" && typeLabel("friend") === "Platonic Synastry", "old platonic labels are kept");
ok(typeLabel("business partner") === "Platonic Synastry" && typeLabel("coworker") === "Platonic Synastry", "old business labels keep the label they were saved with");
ok(typeLabel(null) === "Platonic Synastry" && typeLabel(undefined) === "Platonic Synastry", "missing value shows the platonic label as before");

// Tone: each connection is framed for itself; non-romantic ones never carry romance language
const tone = {
  romantic: toneFor("romantic"), crush: toneFor("crush"), friends: toneFor("friends"),
  business: toneFor("business"), family: toneFor("family"), platonic: toneFor("platonic"),
};
ok(tone.crush.includes("never assume the feeling is mutual") && tone.crush.includes("might"), "crush tone keeps the other side tentative");
ok(!tone.crush.includes("No romance"), "crush is not written as platonic");
ok(tone.business.includes("No romance") && tone.business.includes("collaboration"), "business tone: work focus, no romance");
ok(tone.family.includes("No romance") && tone.family.includes("family"), "family tone: family focus, no romance or flirting");
ok(tone.friends.includes("No romance") && tone.platonic === tone.friends, "friends and old platonic share the friendship tone");
ok(tone.romantic.includes("attraction") && !tone.romantic.includes("No romance"), "romantic tone allows attraction");
ok(toneFor("garbage") === tone.platonic, "unknown values fall back to the friendship tone, as before");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
