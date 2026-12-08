// "Who else in my circle has this?" grouping: exact topic, duplicate contacts, excluded friend, star ids.
// Fictional hits only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/circle.ts
import { circleMatches, markerTopic, starTopic, type CircleHit } from "../lib/circle";

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };

const hits: CircleHit[] = [
  { key: "ada|sun|north", topicKey: markerTopic("north"), friendId: "ada" },
  { key: "ada|sun|north", topicKey: markerTopic("north"), friendId: "ada" },        // the same contact twice
  { key: "ada|moon|north", topicKey: markerTopic("north"), friendId: "ada" },
  { key: "ben|mars|north", topicKey: markerTopic("north"), friendId: "ben" },
  { key: "cy|venus|vertex", topicKey: markerTopic("vertex"), friendId: "cy" },
  { key: "ada|mirach", topicKey: starTopic("mirach"), friendId: "ada" },
  { key: "ben|alpheratz", topicKey: starTopic("alpheratz"), friendId: "ben" },
  { key: "dee|mirach", topicKey: starTopic("mirach"), friendId: "dee" },
];

// Exact marker topic: only North Node contacts, one group per friend
const north = circleMatches(hits, { topicKey: markerTopic("north") });
ok(north.map(g => g.friendId).join(",") === "ada,ben", "North Node matches: one group per friend, nothing from other markers");
ok(north[0].contacts.length === 2, "Ada's duplicate contact counts once (two distinct contacts remain)");
ok(!north.some(g => g.friendId === "cy"), "a Vertex contact does not appear under North Node");

// Excluding the current friend (the "else" view)
const elseView = circleMatches(hits, { topicKey: markerTopic("north"), excludeFriendId: "ada" });
ok(elseView.length === 1 && elseView[0].friendId === "ben", "the 'else' view leaves out the friend being viewed");

// Star topics are keyed by canonical id: Mirach matches Ada and Dee, not Alpheratz
const mirach = circleMatches(hits, { topicKey: starTopic("mirach") });
ok(mirach.map(g => g.friendId).join(",") === "ada,dee", "a fixed star groups by its canonical id");
ok(!mirach.some(g => g.friendId === "ben"), "a different star on the same friend list is not mixed in");

// No filter: every friend, every contact (a combined view)
const all = circleMatches(hits);
ok(all.length === 4 && all.find(g => g.friendId === "ada")!.contacts.length === 3, "without a topic, each friend's distinct contacts are grouped together");

// Empty results are an empty list, not an error
ok(circleMatches(hits, { topicKey: starTopic("regulus") }).length === 0, "a topic with no hits returns no groups");
ok(circleMatches([]).length === 0, "no hits at all returns no groups");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
