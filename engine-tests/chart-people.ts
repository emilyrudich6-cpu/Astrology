// My Charts by person: grouping, pin / hide / restore and ownership, with an in-memory database (fictional people).
// Run: npx tsx engine-tests/chart-people.ts
import Module from "module";
import { readFileSync } from "fs";

type Row = Record<string, any>;
const db: Record<string, Row[]> = { people: [], profiles: [], readings: [], chart_prefs: [], synastry_notes: [], first_reveals: [] };
function table(name: string) {
  const f: [string, any, any][] = [];
  let up: { row: Row; keys: string[] } | null = null;
  const run = () => {
    if (up) {
      const ex = db[name].find(r => up!.keys.every(k => r[k] === up!.row[k]));
      ex ? Object.assign(ex, up.row) : db[name].push({ ...up.row });
      return { data: null, error: null };
    }
    return { data: db[name].filter(r => f.every(([op, k, v]) => (op === "eq" ? r[k] === v : (v as any[]).includes(r[k])))).map(r => ({ ...r })), error: null };
  };
  const q: any = {
    select() { return q; }, eq(k: string, v: any) { f.push(["eq", k, v]); return q; }, in(k: string, v: any[]) { f.push(["in", k, v]); return q; }, limit() { return q; },
    upsert(row: Row, o: any) { up = { row, keys: String(o.onConflict).split(",") }; return q; },
    maybeSingle() { const r = run(); return Promise.resolve({ data: (r.data as any)?.[0] ?? null, error: null }); },
    then(res: any, rej: any) { return Promise.resolve(run()).then(res, rej); },
  };
  return q;
}
const orig = (Module as any)._load;
(Module as any)._load = function (req: string, parent: any, ...rest: any[]) {
  if (req === "./supabase") return { supabaseAdmin: () => ({ from: table }) };
  return orig.call(this, req, parent, ...rest);
};

(async () => {
  const { peopleFor, arrange, setPref, parseKey } = await import("../lib/chart-people");
  let pass = 0, fail = 0;
  const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
  const U = "aaaaaaaa-0000-4000-8000-000000000001", OTHER = "bbbbbbbb-0000-4000-8000-000000000002";
  const SAM1 = "11111111-0000-4000-8000-000000000001", SAM2 = "22222222-0000-4000-8000-000000000002", RIO = "33333333-0000-4000-8000-000000000003", FRIEND = "44444444-0000-4000-8000-000000000004";
  db.people = [
    { id: SAM1, user_id: U, name: "Sam", relationship: "romantic", purchased: false },
    { id: SAM2, user_id: U, name: "Sam", relationship: "platonic", purchased: true },   // same name, different person
    { id: RIO, user_id: U, name: "Rio", relationship: "friend", purchased: false },
  ];
  db.profiles = [{ id: FRIEND, name: "Theo" }];
  const R = (id: string, extra: Row, day: string) => ({ id, user_id: U, kind: "synastry", title: "x", delivered_at: `2026-11-${day}T10:00:00Z`, created_at: `2026-11-${day}T09:00:00Z`, ...extra });
  const readings = [
    R("r1", { person_id: SAM1 }, "20"), R("r2", { person_id: SAM2 }, "22"), R("r3", { friend_id: FRIEND, relationship: "romantic" }, "25"), R("r4", { friend_id: FRIEND, relationship: "platonic" }, "26"),
    { id: "r5", user_id: U, kind: "fullchart", title: "Deep Dive", delivered_at: "2026-11-15T00:00:00Z", created_at: "2026-11-15T00:00:00Z" },
  ];
  db.synastry_notes = [{ reading_id: "r3", user_id: U }, { reading_id: "r3", user_id: U }];

  let { groups } = await peopleFor(U, readings);
  const sams = groups.filter(g => g.name === "Sam");
  ok(sams.length === 2 && new Set(sams.map(g => g.key)).size === 2, "two people named Sam stay separate (keyed by id)");
  const theo = groups.find(g => g.key === `friend:${FRIEND}`)!;
  ok(theo.comparisons.length === 2 && theo.comparisons.map(c => c.mode).join() === "Platonic Synastry,Romantic Synastry", "Theo's Romantic and Platonic comparisons sit under Theo, newest first, with their saved labels");
  ok(theo.comparisons.find(c => c.id === "r3")!.notes === 2, "private note count shows under the right comparison");
  ok(!groups.some(g => g.comparisons.some(c => c.id === "r5")), "the viewer's own Deep Dive isn't filed under a person");
  ok(groups.some(g => g.key === `person:${RIO}` && g.comparisons.length === 0), "a saved chart with no Synastry yet still appears");

  // Pin, hide, restore
  ok((await setPref(U, `person:${RIO}`, "pin")).status === 200, "pin Rio");
  ok((await setPref(U, `person:${SAM2}`, "hide")).status === 200, "hide the second Sam");
  ({ groups } = await peopleFor(U, readings));
  let view = arrange(groups);
  ok(view.pinned.map(g => g.name).join() === "Rio", "pinned people come first");
  ok(view.others.map(g => g.key).join() === [`friend:${FRIEND}`, `person:${SAM1}`].join(), "everyone else stays under All saved charts, latest first; the hidden Sam is gone from it");
  ok(view.hidden.map(g => g.key).join() === `person:${SAM2}`, "the hidden person is listed under Show hidden charts");
  await setPref(U, `person:${SAM2}`, "restore"); await setPref(U, `person:${RIO}`, "unpin");
  view = arrange((await peopleFor(U, readings)).groups);
  ok(view.hidden.length === 0 && view.pinned.length === 0 && view.others.length === 4, "restore and unpin put everyone back");
  ok(readings.length === 5 && db.synastry_notes.length === 2, "pin, hide and restore never remove a chart or a note");

  // Ownership and validation
  ok((await setPref(OTHER, `person:${RIO}`, "pin")).status === 404, "another account can't pin someone else's saved chart");
  db.readings = readings as any;
  ok((await setPref(U, `friend:${FRIEND}`, "pin")).status === 200 && (await setPref(OTHER, `friend:${FRIEND}`, "hide")).status === 404, "a friend can be pinned only by an account that has a Synastry with them");
  ok((await setPref(U, "person:not-a-uuid", "pin")).status === 400 && (await setPref(U, `person:${RIO}`, "delete")).status === 400 && parseKey("Sam") === null, "bad keys and actions are refused");
  ok(!/ai-json|claude|writeJSON/.test(readFileSync("lib/chart-people.ts", "utf8")), "dashboard actions make no AI generation calls");
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
