// Fate Markers board: scores out of 10, the closest contact per marker, ordering, and unknown birth times.
// Fictional people only. Run: READINGS_DRY_RUN=1 npx tsx engine-tests/fate-board.ts
import { fateBoard, fateScore, type FateFriend } from "../lib/fate-board";
import { destinyConnections, type DestinyRow, type DestinyView, type Person } from "../lib/destiny";

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };

const place = { timezone: "America/Denver", latitude: 39.74, longitude: -104.99, place: "Denver" };
const person = (name: string, date: string, time: string | null): Person => ({ name, birth: { name, date, time, ...place } as any });
const ME = person("You", "1990-06-12", "08:15");
const ME_NO_TIME = person("You", "1990-06-12", null);

// Scores: an exact contact is 10, the orb costs points, and the 2° limit still counts as 1
ok(fateScore(0) === 10, "an exact contact scores 10");
ok(fateScore(0.5) === 8 && fateScore(1) === 5, "scores fall with the orb (0.5° → 8, 1° → 5)");
ok(fateScore(2) === 1, "a contact at the 2° limit still scores 1, never 0");

const row = (marker: string, orb: number, point: string, mutual = false): DestinyRow => ({
  tab: marker === "North Node" ? "north" : marker === "South Node" ? "south" : "vertex", from: "them", point, marker,
  aspect: "conjunct", orb, orbText: `${orb.toFixed(2)}°`, generational: false, approximate: false, mutual, text: "",
});
const view = (mine: DestinyRow[]): DestinyView => ({ mine, theirs: [], vertexNeedsTime: { mine: false, theirs: false }, matchCount: mine.length });

// Four fictional friends with fixed contacts, so ranking is checked without the ephemeris
const people = { Ada: person("Ada", "1991-01-01", "10:00"), Ben: person("Ben", "1992-02-02", "11:00"), Cy: person("Cy", "1993-03-03", "12:00"), Dee: person("Dee", "1994-04-04", null) };
const friends: FateFriend[] = Object.values(people).map(p => ({ id: p.name.toLowerCase(), name: p.name, person: p }));
const canned: Record<string, DestinyView> = {
  Ada: view([row("North Node", 0.2, "Sun", true), row("Vertex", 1.5, "Moon")]),
  Ben: view([row("North Node", 1.5, "Mars"), row("South Node", 0.4, "Saturn")]),
  Cy: view([row("Vertex", 0.9, "Venus")]),
  Dee: view([]),
};
const board = fateBoard(ME, friends, (_me, them) => canned[them.name]);

ok(board.north.map(e => e.friendName).join(",") === "Ada,Ben", "North Node ranking: closest first (Ada 0.2°, then Ben 1.5°)");
ok(board.north[0].score === 9 && board.north[0].point === "Sun" && board.north[0].orbText === "0.20°", "Ada's entry shows the score, the point and the orb behind it");
ok(board.north[0].mutual === true, "a contact seen from both sides is flagged as mutual");
ok(board.south.length === 1 && board.south[0].friendName === "Ben" && board.south[0].score === 8, "South Node ranking holds Ben's contact, scored on its own orb");
ok(board.vertex.length === 2 && board.vertex[0].friendName === "Cy" && board.vertex[0].score === 6, "Vertex ranking: Cy (0.9°) ahead of Ada (1.5°)");
ok(board.vertexNeedsTime === false, "with my birth time, the Vertex ranking is shown");
ok(board.withoutContact.join(",") === "Dee", "a friend with no contact on any marker is listed, not ranked");
ok(!board.north.some(e => e.friendName === "Dee") && !board.vertex.some(e => e.friendName === "Dee"), "and never appears in a ranking");

// Unknown birth time: no Vertex ranking at all, and the reason is reported, not guessed
const noTime = fateBoard(ME_NO_TIME, friends, (_me, them) => canned[them.name]);
ok(noTime.vertexNeedsTime === true && noTime.vertex.length === 0, "without my birth time there's no Vertex ranking");
ok(noTime.north.length === 2 && noTime.south.length === 1, "North and South still rank without my birth time");

// Real engine, fictional charts: the board runs end to end and keeps the same rules
const real = fateBoard(ME, friends.slice(0, 3), destinyConnections);
ok(Array.isArray(real.north) && Array.isArray(real.south) && Array.isArray(real.vertex), "the real Destiny Connections engine produces the three rankings");
ok(real.north.every(e => e.score >= 1 && e.score <= 10 && e.orb <= 2), "every real entry scores 1–10 and sits within the 2° marker orb");
const realNoTime = fateBoard(ME_NO_TIME, [{ id: "ada", name: "Ada", person: people.Ada }], destinyConnections);
ok(realNoTime.vertex.length === 0 && realNoTime.vertexNeedsTime, "real engine: unknown birth time never produces a Vertex ranking");

// Vertex and Anti-Vertex are one Vertex ranking; the exact point is kept, and one friend appears once in it
const av = fateBoard(ME, [{ id: "eve", name: "Eve", person: person("Eve", "1991-01-01", "10:00") }, { id: "fay", name: "Fay", person: person("Fay", "1992-02-02", "11:00") }], (_me, them) =>
  them.name === "Eve" ? view([row("Anti-Vertex", 0.6, "Jupiter"), row("Vertex", 1.6, "Sun")]) : view([row("Anti-Vertex", 1.2, "Moon")]));
ok(av.vertex.length === 2 && av.vertex[0].friendName === "Eve" && av.vertex[0].onPoint === "Anti-Vertex", "an Anti-Vertex contact ranks under Vertex and keeps the Anti-Vertex as its point");
ok(av.vertex.filter(e => e.friendName === "Eve").length === 1 && av.vertex[0].orb === 0.6, "a friend with both ends counts once, at the closer contact");
ok(av.vertex[1].onPoint === "Anti-Vertex" && av.vertex[1].friendName === "Fay", "Fay (1.2°) ranks under Vertex with her Anti-Vertex contact");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
