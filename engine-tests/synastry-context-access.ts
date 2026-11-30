// Who may lend natal context to a Synastry, with a fake database (fictional people, no network).
// Run: npx tsx engine-tests/synastry-context-access.ts
import Module from "module";
import path from "path";

type Row = Record<string, any>;
const db: Record<string, Row[]> = { friend_settings: [], readings: [], people: [], profiles: [], friendships: [] };
let columnMissing = false;
const queries: string[] = [];
function table(name: string) {
  const filters: [string, any][] = [];
  const q: any = {
    select() { return q; }, eq(k: string, v: any) { filters.push([k, v]); return q; }, not() { return q; }, order() { return q; }, limit() { return q; },
    in() { return q; }, or() { return q; }, match(m: Row) { Object.entries(m).forEach(e => filters.push(e as any)); return q; },
    get rows() { return db[name].filter(r => filters.every(([k, v]) => r[k] === v)); },
    maybeSingle() { queries.push(`${name}:${filters.map(f => f[0]).join(",")}`); if (name === "friend_settings" && columnMissing) return Promise.resolve({ data: null, error: { message: "column missing" } }); return Promise.resolve({ data: q.rows[0] ?? null, error: null }); },
    single() { return q.maybeSingle(); },
    then(res: any) { queries.push(`${name}:${filters.map(f => f[0]).join(",")}`); return Promise.resolve({ data: q.rows, error: null }).then(res); },
  };
  return q;
}
const fakeSupabase = { supabaseAdmin: () => ({ from: table }), currentUser: async () => null, isAdmin: () => false };
const orig = (Module as any)._load;
(Module as any)._load = function (req: string, parent: any, ...rest: any[]) {
  if (/[\\/]lib[\\/]supabase(\.ts)?$/.test(path.resolve(path.dirname(parent?.filename ?? ""), req)) || req === "./supabase" || req === "@/lib/supabase") return fakeSupabase;
  return orig.call(this, req, parent, ...rest);
};

(async () => {
  const { resolveContexts, contextKey, natalContextAllowed } = await import("../lib/natal-context-server");
  let pass = 0, fail = 0;
  const ok = (c: unknown, m: string) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
  const place = { timezone: "America/Chicago", latitude: 41.88, longitude: -87.63, birth_place: "Chicago, IL" };
  const ME = { id: "u-ivy", name: "Ivy", birth_date: "1991-04-10", birth_time: "20:30", ...place };
  const FRIEND = { id: "u-theo", name: "Theo", birth_date: "1993-03-15", birth_time: "12:05", ...place };
  const SAVED = { id: "p-sam", name: "Sam", birth_date: "1993-03-15", birth_time: "12:05", relationship: "romantic", ...place }; // same details as Theo on purpose
  const row = { user_id: ME.id, friend_id: FRIEND.id };

  // Friend, no opt-in yet (the default)
  db.friend_settings = [{ owner_id: FRIEND.id, friend_id: ME.id, compare_allowed: true, natal_context_allowed: false }];
  let ctx = await resolveContexts(row, ME, { kind: "friend", profile: FRIEND });
  ok(ctx.a?.ref === "self:u-ivy" && ctx.b === null, "friend without the natal opt-in: only my own context is used");
  // Friend opts in
  db.friend_settings[0].natal_context_allowed = true;
  ctx = await resolveContexts(row, ME, { kind: "friend", profile: FRIEND });
  ok(ctx.b?.ref === "friend:u-theo" && ctx.b.name === "Theo", "friend who opted in: their calculated context, bound to their account");
  const keyOn = contextKey("pair", "romantic", ctx);
  // Revoked
  db.friend_settings[0].natal_context_allowed = false;
  ok(!(await natalContextAllowed(FRIEND.id, ME.id)), "revoked: permission reads as off right away");
  const keyOff = contextKey("pair", "romantic", await resolveContexts(row, ME, { kind: "friend", profile: FRIEND }));
  ok(keyOn !== keyOff, "revoking changes the context key, so a refresh drops the friend's context");
  // Migration not applied yet
  db.friend_settings[0].natal_context_allowed = true; columnMissing = true;
  ok((await resolveContexts(row, ME, { kind: "friend", profile: FRIEND })).b === null, "opt-in column missing (011 not applied): treated as no");
  columnMissing = false;
  // The opt-in only covers the direction it was given in
  db.friend_settings = [{ owner_id: ME.id, friend_id: FRIEND.id, natal_context_allowed: true }];
  ok((await resolveContexts(row, ME, { kind: "friend", profile: FRIEND })).b === null, "my opt-in for Theo doesn't open Theo's context to me");

  // Saved chart: calculated from what I typed, never matched to an account with the same details
  queries.length = 0;
  ctx = await resolveContexts({ user_id: ME.id, person_id: SAVED.id }, ME, { kind: "person", person: SAVED });
  ok(ctx.b?.ref === "person:p-sam" && ctx.b.source === "calculated", "saved chart: its own calculated context");
  ok(!queries.some(q => q.startsWith("profiles") || (q.startsWith("readings") && q.includes("u-theo"))) && !queries.some(q => q.includes("birth_date")), "saved chart: no lookup of anyone's account or Deep Dive by birth details");

  // Deep Dive label only with a matching structured Deep Dive on my account
  const { natalChart } = await import("../lib/engine/natal");
  const c = natalChart({ name: "Ivy", date: ME.birth_date, time: ME.birth_time, timezone: ME.timezone, latitude: ME.latitude, longitude: ME.longitude });
  db.readings = [{ user_id: ME.id, kind: "fullchart", body: JSON.stringify({ v: "fullchart1", calc: { wheel: { planets: c.planets.map(p => ({ name: p.name, lon: p.lon })), asc: c.angles![0].lon } } }) }];
  ctx = await resolveContexts({ user_id: ME.id, person_id: SAVED.id }, ME, { kind: "person", person: SAVED });
  ok(ctx.a?.source === "deepdive", "my matching Deep Dive: labeled as Deep Dive");
  ctx = await resolveContexts({ user_id: ME.id, person_id: SAVED.id }, { ...ME, birth_time: "21:30" }, { kind: "person", person: SAVED });
  ok(ctx.a?.source === "calculated", "after I change my birth time: the old Deep Dive isn't used, context is rebuilt from the chart");

  // Refresh dedupe key: same inputs → same key; relationship or chart change → new key
  const k1 = contextKey("pair", "romantic", ctx), k2 = contextKey("pair", "romantic", ctx), k3 = contextKey("pair", "platonic", ctx);
  ok(k1 === k2 && k1 !== k3, "refresh key: stable for the same pair, mode and contexts; changes with the mode");
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
