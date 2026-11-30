// "Fixed stars": one list per chart, tightest orb first, with the orb rule and how approximate the orbs are.
// Server-rendered from verified natal positions; no birth details are shown beyond the chart itself.
import { STAR_CATALOG_VERSION } from "@/lib/engine/stars";

export interface StarRow { star: string; on: string; orb: string; flavour: string }

export default function FixedStarsList({ rows, orbRule, timeKnown = true, id = "fixed-stars", headingLevel = 2, heading = true }: { rows: StarRow[]; orbRule: string; timeKnown?: boolean; id?: string; headingLevel?: 2 | 3; heading?: boolean }) {
  const H = `h${headingLevel}` as "h2" | "h3";
  return (
    <section className="doc-section fixed-stars" id={id} aria-label={heading ? undefined : "Fixed stars"} aria-labelledby={heading ? `${id}-h` : undefined}>
      {heading && <H id={`${id}-h`}>Fixed stars</H>}
      <p className="doc-intro">Bright stars sitting {orbRule} of a planet or angle in this chart. Tightest first.</p>
      {rows.length ? (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead><tr><th scope="col">Star</th><th scope="col">Planet or angle</th><th scope="col">Orb</th><th scope="col">What it adds</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.star + r.on}><th scope="row">{r.star}</th><td>{r.on === "Ascendant" ? "Rising (Ascendant)" : r.on}</td><td>{r.orb}</td><td>{r.flavour}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <p className="hint">No star in our catalog sits {orbRule} of a planet or angle in this chart. That&apos;s common: these contacts are rare and tight.</p>}
      <p className="doc-fine">Orbs are approximate: star positions are J2000 coordinates moved to the birth date with a standard precession rate Catalog: {STAR_CATALOG_VERSION}.{timeKnown ? "" : " Birth time unknown: angles are left out, and only planet contacts that hold all day are listed."}</p>
    </section>
  );
}
