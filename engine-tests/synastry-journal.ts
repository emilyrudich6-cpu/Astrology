// Synastry journal: access, idempotency, invalidation and failure, with an in-memory database and fictional people.
// Run: READINGS_DRY_RUN=1 npx tsx engine-tests/synastry-journal.ts
import Module from "module";
import { randomUUID } from "crypto";

type Row = Record<string, any>;
const db: Record<string, Row[]> = { readings: [], synastry_notes: [], synastry_reflections: [], purchases: [] };
let friendAccess = true;

// --- A small fake of the Supabase query builder: eq/neq/lt/or filters, select, insert, update, delete, upsert
function match(r: Row, f: [string, string, any][]) {
  return f.every(([op, k, v]) => op === "eq" ? r[k] === v : op === "neq" ? r[k] !== v : op === "lt" ? r[k] != null && r[k] < v : op === "is" ? (r[k] ?? null) === v : op === "or" ? v.some((alt: any) => match(r, [alt])) : true);
}
function parseOr(s: string): [string, string, any][] {
  return s.split(",").map(p => { const [k, op, ...rest] = p.split("."); const v = rest.join("."); return [op, k, v === "null" ? null : v] as [string, string, any]; });
}
function table(name: string) {
  const f: [string, string, any][] = [];
  let mode: "select" | "update" | "delete" | "insert" = "select", patch: Row | null = null, inserted: Row[] = [], orderBy: [string, boolean][] = [];
  const run = () => {
    if (mode === "insert") return { data: inserted, error: null };
    const rows = db[name].filter(r => match(r, f));
    if (mode === "update") rows.forEach(r => Object.assign(r, patch));
    if (mode === "delete") db[name] = db[name].filter(r => !rows.includes(r));
    const sorted = [...rows].sort((a, b) => { for (const [k, asc] of orderBy) { if (a[k] !== b[k]) return (a[k] < b[k] ? -1 : 1) * (asc ? 1 : -1); } return 0; });
    return { data: sorted.map(r => ({ ...r })), error: null };
  };
  const q: any = {
    select() { return q; }, eq(k: string, v: any) { f.push(["eq", k, v]); return q; }, neq(k: string, v: any) { f.push(["neq", k, v]); return q; },
    is(k: string, v: any) { f.push(["is", k, v]); return q; }, or(s: string) { f.push(["or", "", parseOr(s)]); return q; },
    order(k: string, o?: { ascending?: boolean }) { orderBy.push([k, o?.ascending ?? true]); return q; }, limit() { return q; },
    insert(o: Row) { mode = "insert"; const row = { id: randomUUID(), revision: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...o }; db[name].push(row); inserted = [row]; return q; },
    upsert(o: Row, opt: any) { const keys = String(opt.onConflict).split(","); if (!db[name].some(r => keys.every(k => r[k] === o[k]))) db[name].push({ status: "idle", ...o }); mode = "insert"; inserted = []; return q; },
    update(p: Row) { mode = "update"; patch = p; return q; }, delete() { mode = "delete"; return q; },
    maybeSingle() { const r = run(); return Promise.resolve({ data: r.data[0] ?? null, error: null }); },
    single() { return q.maybeSingle(); },
    then(res: any, rej: any) { return Promise.resolve(run()).then(res, rej); },
  };
  return q;
}
const fakeSupabase = { supabaseAdmin: () => ({ from: table }), currentUser: async () => null, isAdmin: () => false };
const fakeFriendships = { compareAccess: async () => (friendAccess ? { ok: true, viewer: {}, friend: {} } : { ok: false, reason: "no_permission" }) };
const orig = (Module as any)._load;
(Module as any)._load = function (req: string, parent: any, ...rest: any[]) {
  if (req === "./supabase") return fakeSupabase;
  if (req === "./friendships") return fakeFriendships;
  return orig.call(this, req, parent, ...rest);
};

(async () => {
  const J = await import("../lib/synastry-journal");
  const { synastryDocReading } = await import("../lib/synastry-doc");
  let pass = 0, fail = 0;
  const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
  const logs: string[] = [];
  const origErr = console.error; console.error = (...a: any[]) => { logs.push(a.map(String).join(" ")); };

  const place = { timezone: "America/Chicago", latitude: 41.88, longitude: -87.63 };
  const body = (await synastryDocReading({ name: "Ivy", date: "1991-04-10", time: "20:30", ...place }, { name: "Theo", date: "1993-03-15", time: "12:05", ...place }, "romantic", new Date("2026-11-30"))).body;
  const AUTHOR = "u-ivy", FRIEND = "u-theo";
  const R = { id: "r-1", user_id: AUTHOR, kind: "synastry", friend_id: FRIEND, relationship: "romantic", delivered_at: "2026-11-20T00:00:00Z", body };
  db.readings.push(R);
  const NOTE = "We had a great conversation and still haven't picked a day to see each other."; // fictional QA note

  let calls = 0, fail_next = false;
  const later: (() => Promise<void>)[] = [];
  const queue = (fn: () => Promise<void>) => { later.push(fn); };
  const flush = async () => { while (later.length) await later.shift()!(); };
  const gen = async (_task: string, data: any) => {
    calls++;
    if (fail_next) { fail_next = false; throw new Error("generator down"); }
    ok(Array.isArray(data.journal_untrusted) && data.journal_untrusted.length <= J.NOTES_FOR_REFLECTION && data.contacts.length <= 6 && !JSON.stringify(data).includes("1993-03-15"), "generator gets a few notes (marked untrusted), report contacts, and no birth details");
    const c = data.contacts[0];
    return { contact_id: c.id, reflection: "You wrote that the conversation came easily, and that a day to meet hasn't been picked yet.",
      observation: `In your chart, ${c.contact} could look like ease in talking that doesn't yet turn into plans.`,
      question: "What would making a plan together, and following through on it, look like for you?" };
  };

  // 1. Access: only the author
  ok((await J.journalAccess(FRIEND, R.id)).ok === false, "the friend has no access to the author's journal");
  ok((await J.journalAccess(null, R.id)).ok === false, "signed out: no access");
  ok((await J.requestReflection(FRIEND, R.id, queue, gen)).status === 404 && calls === 0, "the friend can't generate a reflection");
  ok((await J.journalAccess(AUTHOR, R.id)).ok, "the author has access");

  // 2. Saving a note never generates
  const created = await J.createNote(AUTHOR, R.id, { body: NOTE, happened_on: "2026-11-28" });
  ok("note" in created && calls === 0 && later.length === 0, "saving a note doesn't start a reflection");
  ok(!("note" in await J.createNote(AUTHOR, R.id, { body: "  ", happened_on: "2026-11-28" })), "an empty note is refused");
  ok((await J.listNotes(FRIEND, R.id)).length === 0, "the friend lists zero notes");

  // 3. Deliberate update, then repeat and double clicks
  const s1 = await J.requestReflection(AUTHOR, R.id, queue, gen);
  const s2 = await J.requestReflection(AUTHOR, R.id, queue, gen); // second click while the first is in flight
  ok(s1.state === "started" && s2.state === "pending" && later.length === 1, "a double click starts one job");
  await flush();
  let st = await J.journalState(AUTHOR, R.id, body);
  ok(calls === 1 && st.reflection?.reflection.startsWith("You wrote that") && /could look like/.test(st.reflection.observation) && /plan/.test(st.reflection.question), "one reflection: reflects the conversation and asks about making and keeping a plan");
  const s3 = await J.requestReflection(AUTHOR, R.id, queue, gen);
  ok(s3.state === "ready" && later.length === 0 && calls === 1, "clicking again with the same notes does no new work");
  ok(db.readings[0].body === body && db.purchases.length === 0, "the report body and purchases are untouched");

  // 4. Editing an included note invalidates the reflection
  const noteId = (created as any).note.id;
  await J.updateNote(AUTHOR, R.id, noteId, { body: NOTE + " We talked again today.", happened_on: "2026-11-28" });
  st = await J.journalState(AUTHOR, R.id, body);
  ok(st.reflection === null && !st.upToDate, "editing an included note clears the old reflection");

  // 5. Edit while a reflection is being written: the result is discarded
  await J.requestReflection(AUTHOR, R.id, queue, gen);
  await J.updateNote(AUTHOR, R.id, noteId, { body: "Changed again.", happened_on: "2026-11-29" });
  await flush();
  st = await J.journalState(AUTHOR, R.id, body);
  ok(st.reflection === null && db.synastry_reflections[0].status === "idle", "a note edited mid-flight: the in-flight result isn't saved");

  // 6. Delete while a reflection is being written
  const n2 = (await J.createNote(AUTHOR, R.id, { body: "Second fictional note.", happened_on: "2026-11-29" }) as any).note;
  await J.requestReflection(AUTHOR, R.id, queue, gen);
  await J.deleteNote(AUTHOR, R.id, n2.id);
  await flush();
  st = await J.journalState(AUTHOR, R.id, body);
  ok(st.reflection === null && !JSON.stringify(db.synastry_reflections).includes("Second fictional note"), "a note deleted mid-flight can't reappear in a reflection");

  // 7. Lost permission mid-flight, and afterwards
  await J.requestReflection(AUTHOR, R.id, queue, gen);
  friendAccess = false;
  await flush();
  ok((await J.journalState(AUTHOR, R.id, body)).reflection === null, "permission lost mid-flight: nothing saved");
  ok((await J.journalAccess(AUTHOR, R.id)).ok === false && (await J.requestReflection(AUTHOR, R.id, queue, gen)).status === 403, "permission lost: the journal closes with the comparison");
  friendAccess = true;

  // 8. Generation failure keeps everything else
  fail_next = true;
  await J.requestReflection(AUTHOR, R.id, queue, gen);
  await flush();
  st = await J.journalState(AUTHOR, R.id, body);
  ok(st.failed && st.reflection === null && st.notes.length === 1 && db.readings[0].body === body, "generator failure: marked failed, notes and report unchanged");
  ok(!logs.join(" ").includes("Changed again") && !logs.join(" ").includes("fictional"), "logs never contain note text");
  const again = await J.requestReflection(AUTHOR, R.id, queue, gen); await flush();
  ok(again.state === "started" && (await J.journalState(AUTHOR, R.id, body)).reflection, "after a failure, trying again works");

  // 9. A changed report version (e.g. a context refresh) hides the old reflection until it's updated
  ok((await J.journalState(AUTHOR, R.id, body + " ")).reflection === null, "a new report version hides the old reflection");

  // 10. Guards on generated text
  const contacts = J.reportContacts(JSON.parse(body));
  const bad = J.verifyReflection({ contact_id: contacts[0].id, reflection: "You wrote that he went quiet.", observation: `In your chart, ${contacts[0].contact} could look like this.`, question: "Why does Theo want distance?" }, contacts, "Theo", 1, true);
  ok(bad.question !== "Why does Theo want distance?" && bad.reflection.startsWith("You wrote about"), "a line about what the other person wants is replaced");
  const invented = J.verifyReflection({ contact_id: "s99", reflection: "You wrote that it was easy.", observation: "In your chart, Venus trine Mars at 0°01′ could look like ease.", question: "What next?" }, contacts, "Theo", 1, false);
  ok(invented.contactId === contacts[0].id && invented.observation.includes(contacts[0].contact), "an unknown contact falls back to a real report contact");
  ok(J.speaksForOther("They will cancel again.", "Theo") && J.speaksForOther("Theo secretly prefers texting", "Theo") && !J.speaksForOther("You wrote that you felt calm.", "Theo"), "guard catches statements about the other person's future or motives");

  console.error = origErr;
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
