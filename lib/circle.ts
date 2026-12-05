// "Who else in my circle has this?": group the server-authorized contact hits by friend for one exact topic.
// Hits are built on the server from friends who currently share with the viewer; this module only groups them.
// Canonical keys, never display strings: topicKey is e.g. "marker:north", "marker:vertex", "star:mirach";
// hit.key identifies one directional contact, so the same contact seen twice collapses to one.

export interface CircleHit { key: string; topicKey: string; friendId: string }

/** The topic key for a Fate Marker group or a canonical fixed star */
export const markerTopic = (group: "north" | "south" | "vertex") => `marker:${group}`;
export const starTopic = (starId: string) => `star:${starId}`;

export interface CircleGroup<T extends CircleHit = CircleHit> { friendId: string; contacts: T[] }

/** Matches for one topic, one group per friend. Excludes the friend being viewed, so "else" never repeats them. */
export function circleMatches<T extends CircleHit>(
  hits: T[],
  { topicKey, excludeFriendId }: { topicKey?: string; excludeFriendId?: string } = {},
): CircleGroup<T>[] {
  const groups = new Map<string, Map<string, T>>();
  for (const hit of hits) {
    if (topicKey && hit.topicKey !== topicKey) continue;
    if (hit.friendId === excludeFriendId) continue;
    if (!groups.has(hit.friendId)) groups.set(hit.friendId, new Map());
    groups.get(hit.friendId)!.set(hit.key, hit);
  }
  return Array.from(groups, ([friendId, contacts]) => ({ friendId, contacts: [...contacts.values()] }));
}
