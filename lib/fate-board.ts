// Fate Markers (membership): which friends' charts most closely connect to my North Node, South Node and Vertex.
// Built on the Destiny Connections engine (lib/destiny.ts), so the same orb and unknown-birth-time rules apply.
// Each friend counts once per marker, at their closest contact. Scores are out of 10 and come from the orb:
//   score = max(1, round(10 × (1 − orb ÷ 2)))   — an exact contact is 10; a contact at the 2° limit scores 1.
// The board never includes birth details; the caller passes only friends whose sharing is active right now.
import { destinyConnections, type DestinyRow, type DestinyView, type Person } from "./destiny";

export const FATE_ORB = 2; // degrees: the marker orb used by Destiny Connections
export const fateScore = (orb: number) => Math.max(1, Math.round(10 * (1 - orb / FATE_ORB)));

export interface FateEntry {
  friendId: string; friendName: string; score: number;
  point: string;        // the friend's point that sits on the marker, e.g. "Venus"
  marker: string;       // ranking group: "North Node" | "South Node" | "Vertex" (Vertex and Anti-Vertex share one group)
  onPoint: string;      // the exact point of mine the contact sits on: "North Node", "South Node", "Vertex" or "Anti-Vertex"
  orb: number; orbText: string;
  approximate: boolean; // a birth time was missing on either side
  mutual: boolean;      // the same contact is seen from their side too
}
export interface FateFriend { id: string; name: string; person: Person }
export interface FateBoard {
  north: FateEntry[]; south: FateEntry[]; vertex: FateEntry[];
  vertexNeedsTime: boolean;   // my birth time is unknown, so there is no Vertex ranking
  withoutContact: string[];   // friends with no contact on any of my three markers
}
type Connections = (me: Person, them: Person) => DestinyView;

// Vertex and Anti-Vertex are one ranking (the Vertex point); the actual point is kept in onPoint
const groupOf = (point: string) => (point === "Anti-Vertex" ? "Vertex" : point);

const MARKERS: { key: "north" | "south" | "vertex"; marker: string }[] = [
  { key: "north", marker: "North Node" }, { key: "south", marker: "South Node" }, { key: "vertex", marker: "Vertex" },
];

/** The three rankings for one member. Friends are scored against my own chart points, never the reverse. */
export function fateBoard(me: Person, friends: FateFriend[], connections: Connections = destinyConnections): FateBoard {
  const board: FateBoard = { north: [], south: [], vertex: [], vertexNeedsTime: !me.birth.time, withoutContact: [] };
  for (const f of friends) {
    const view = connections(me, f.person);
    // Their points sitting on my markers (view.mine); keep only the closest contact per marker
    const best = new Map<string, DestinyRow>();
    for (const row of view.mine) {
      const group = groupOf(row.marker);
      const cur = best.get(group);
      if (!cur || row.orb < cur.orb) best.set(group, row);
    }
    let any = false;
    for (const { key, marker } of MARKERS) {
      const row = best.get(marker);
      if (!row) continue;
      any = true;
      board[key].push({
        friendId: f.id, friendName: f.name, score: fateScore(row.orb), point: row.point, marker, onPoint: row.marker,
        orb: row.orb, orbText: row.orbText, approximate: row.approximate, mutual: row.mutual,
      });
    }
    if (!any) board.withoutContact.push(f.name);
  }
  const rank = (a: FateEntry, b: FateEntry) => b.score - a.score || a.orb - b.orb || a.friendName.localeCompare(b.friendName);
  board.north.sort(rank); board.south.sort(rank); board.vertex.sort(rank);
  if (board.vertexNeedsTime) board.vertex = []; // no Vertex without my birth time: say so, don't guess
  return board;
}
