// One soft lavender transit card: the standout line up front, the technical details folded underneath
import type { TodayCard as Card } from "@/lib/today";

export default function TodayCard({ card, kicker }: { card: Card; kicker?: string }) {
  return (
    <article className="today-card">
      <p className="today-badge"><span className="today-dot" aria-hidden="true">✦</span><span className="today-pill">{card.badge}</span>{kicker && <span className="today-kicker">{kicker}</span>}</p>
      <h2>{card.title}</h2>
      <p className="today-text">{card.text}</p>
      {card.fromReading && <p className="today-from">Following up on your Deep Dive: <em>{card.fromReading}</em></p>}
      <details className="today-details">
        <summary>The details</summary>
        <p>{card.details.join(" · ")}</p>
      </details>
    </article>
  );
}
