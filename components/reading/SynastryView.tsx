import ChartWheel from "@/components/ChartWheel";
import { Rich, Inline, byId } from "./Rich";
import type { SynastryDoc } from "@/lib/synastry-doc";
import { typeLabel } from "@/lib/relationship";
import type { StarOverlay } from "@/lib/shared-stars-server";
import { sharedStarText, sharedStarCount } from "@/lib/fixed-stars";

const TAG_CLASS: Record<string, string> = {
  SWEET: "tag-sweet", HEAT: "tag-heat", GLUE: "tag-glue", INTENSE: "tag-intense", ELECTRIC: "tag-electric", FOGGY: "tag-foggy", FRICTION: "tag-friction",
};

const joinNames = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export default function SynastryView({ doc, stars }: { doc: SynastryDoc; stars?: StarOverlay | null }) {
  const { calc: c, text: t } = doc;
  const A = c.header.a, B = c.header.b;
  const rows: [string, keyof typeof A][] = [["Born", "born"], ["Sun", "sun"], ["Moon", "moon"], ["Rising", "rising"], ["Venus", "venus"], ["Mars", "mars"], ["Born with", "bornWith"]];
  const aspect = (id: string) => c.aspects.find(a => a.id === id);
  const overlayTable = (rowsIn: typeof c.aInB, notes: typeof t.aInB, owner: string, guest: string) => rowsIn && (
    <div className="doc-table-wrap">
      <table className="doc-table">
        <thead><tr><th scope="col">{guest}'s planet</th><th scope="col">In {owner}'s house</th><th scope="col">What it means</th><th scope="col">How it feels to {owner}</th></tr></thead>
        <tbody>{rowsIn.map((r, i) => {
          const n = byId(notes, r.id, i);
          return <tr key={r.id}><th scope="row">{r.planet}</th><td>{r.where.replace(`${owner}'s `, "")}</td><td><Inline text={n?.meaning ?? ""} /></td><td className="doc-feel">{n?.feel}</td></tr>;
        })}</tbody>
      </table>
    </div>
  );

  return (
    <div className="doc" data-footer={`${A.name} + ${B.name} · Synastry · For entertainment and self-reflection`}>
      <header className="doc-cover doc-cover-duo">
        <div className="doc-duo-wheels" aria-hidden="true">
          {c.wheels.map((w, i) => <ChartWheel key={i} planets={w.planets} cusps={w.cusps} asc={w.asc} label={i ? B.name : A.name} />)}
        </div>
        <div className="doc-cover-text">
          <p className="type-label">{typeLabel(c.header.relationship)}</p>
          <h1>{A.name} + {B.name}</h1>
          <p className="doc-cover-sub">{c.header.subtitle}</p>
        </div>
      </header>

      <div className="doc-table-wrap">
        <table className="doc-table doc-versus">
          <thead><tr><th scope="col"></th><th scope="col">{A.name}</th><th scope="col">{B.name}</th></tr></thead>
          <tbody>{rows.map(([label, k]) => <tr key={k}><th scope="row">{label}</th><td>{A[k]}</td><td>{B[k]}</td></tr>)}</tbody>
        </table>
      </div>

      <section className="doc-section" id="syn-vibe">
        <h2>The vibe in one breath</h2>
        <Rich text={t.vibe} />
        {t.top5?.length > 0 && (
          <div className="doc-callout">
            <h3>Top {t.top5.length} signatures</h3>
            <ol className="doc-list">{t.top5.map(x => {
              const a = aspect(x.id);
              return <li key={x.id}><strong>{a?.aspect}</strong>{a ? ` (${a.orb} orb)` : ""}: <Inline text={x.line} /></li>;
            })}</ol>
          </div>
        )}
        {c.header.note.map((n, i) => <p key={i} className="doc-fine">{n}</p>)}
      </section>

      {/* Natal context: which of the calculated contacts carry extra weight for these two people, and why */}
      {c.emphasis && (t.standout?.length ?? 0) > 0 && (
        <section className="doc-section syn-standout" id="syn-standout" aria-labelledby="syn-standout-h">
          <h2 id="syn-standout-h">Why these connections stand out</h2>
          <p className="doc-intro">Read with {joinNames(c.emphasis.used)}. The aspects and orbs are the same ones listed below; this explains which carry extra weight for you two.</p>
          <ol className="syn-standout-list">{t.standout!.map(x => {
            const a = aspect(x.id);
            return a ? <li key={x.id}><h4>{a.aspect} <span className="doc-sub">orb {a.orb}</span></h4><Inline text={x.why} /></li> : null;
          })}</ol>
        </section>
      )}

      {(c.aInB || c.bInA) && (
        <section className="doc-section" id="syn-houses">
          <h2>Side by side: who lands in whose house</h2>
          <p className="doc-intro">The house is the part of life the other person lights up.</p>
          {c.aInB && <><h3 className="doc-h3">{A.name}'s planets in {B.name}'s chart</h3>{overlayTable(c.aInB, t.aInB, B.name, A.name)}</>}
          {c.bInA && <><h3 className="doc-h3">{B.name}'s planets in {A.name}'s chart</h3>{overlayTable(c.bInA, t.bInA, A.name, B.name)}</>}
        </section>
      )}

      <section className="doc-section" id="syn-aspects">
        <h2>The aspects that matter</h2>
        <p className="doc-intro">Tightest first. A smaller orb means a louder, more constant effect.</p>
        <div className="doc-aspects">
          {c.aspects.map((a, i) => {
            const n = byId(t.aspects, a.id, i);
            const node = (a as any).node as { conjoined: string | null } | undefined;
            const nn = node?.conjoined ? t.nodeNotes?.find(x => x.id === a.id) : undefined;
            return (
              <div key={a.id} className="doc-aspect">
                {/* A contact with the nodal axis gets no good/bad tag */}
                {node ? <span className="doc-tag tag-node">NODAL AXIS</span> : <span className={`doc-tag ${TAG_CLASS[n?.tag ?? ""] ?? ""}`}>{n?.tag ?? ""}</span>}
                <div>
                  <h4>{a.aspect} <span className="doc-sub">orb {a.orb}</span></h4>
                  <Rich text={n?.text} />
                  {nn && (
                    <ul className="node-notes">
                      <li><strong>{node!.conjoined === "south" ? "Familiar pattern" : "Growth theme"}:</strong> <Inline text={nn.pattern} /></li>
                      <li><strong>Working with it:</strong> <Inline text={nn.works} /></li>
                      <li><strong>Watch for:</strong> <Inline text={nn.hard} /></li>
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Shared fixed stars: a star within 1° of a planet or angle in both charts, grouped by the chart connection */}
      {/* My Charts links here, so a pair with no shared star says so instead of omitting the section */}
      {stars && stars.groups.length === 0 && (
        <section className="doc-section" id="syn-stars">
          <h2>Shared fixed stars</h2>
          <p className="doc-intro">No star in our catalog sits within 1° of a planet or angle in both charts. That&apos;s common.</p>
        </section>
      )}
      {stars && stars.groups.length > 0 && (
        <details className="doc-section shared-stars" id="syn-stars">
          <summary><h2>Shared fixed stars</h2> <span className="doc-sub">{sharedStarCount(stars.groups)}</span></summary>
          <p className="doc-intro">The same star within 1° of a point in each chart, each worked out for its own birth date. Orbs are approximate.</p>
          <ul className="shared-star-list">{stars.groups.map(g => (
            <li key={g.key}>
              <h4>{stars.nameA}&apos;s {g.pointA === "Ascendant" ? "Rising" : g.pointA} + {stars.nameB}&apos;s {g.pointB === "Ascendant" ? "Rising" : g.pointB}
                {g.aspect && <span className="doc-sub"> · {g.aspect.type}, orb {g.aspect.orb}</span>}</h4>
              <p>{sharedStarText(g, stars.nameA, stars.nameB, stars.romantic)}</p>
              <ul className="shared-star-orbs">{g.stars.map(s => (
                <li key={s.id}><strong>{s.name}</strong>: {stars.nameA} {s.orbA} · {stars.nameB} {stars.privateB ? "within 1°" : s.orbB}</li>
              ))}</ul>
            </li>
          ))}</ul>
        </details>
      )}

      {t.retroTitle && (
        <section className="doc-section">
          <h2>{t.retroTitle}</h2>
          <Rich text={t.retroText} />
        </section>
      )}

      {t.keyDates?.length > 0 && (
        <section className="doc-section" id="syn-dates">
          <h2>The next key dates</h2>
          <div className="doc-table-wrap">
            <table className="doc-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Sky event</th><th scope="col">For {A.name} + {B.name}</th></tr></thead>
              <tbody>{t.keyDates.map(k => {
                const e = c.keyDates.find(x => x.id === k.id);
                return e ? <tr key={k.id}><th scope="row">{e.date}</th><td>{e.sky}</td><td><Inline text={k.forBoth} /></td></tr> : null;
              })}</tbody>
            </table>
          </div>
        </section>
      )}

      <section className="doc-section">
        <h2>The bottom line</h2>
        <Rich text={t.bottomLine} />
        {t.ritual?.title && (
          <div className="doc-callout">
            <h3>{t.ritual.title}</h3>
            <Rich text={t.ritual.text} />
          </div>
        )}
      </section>

      <p className="doc-fine">Tropical zodiac, Placidus houses. For entertainment and self-reflection: it describes tendencies, not anyone's feelings or choices.</p>
    </div>
  );
}
