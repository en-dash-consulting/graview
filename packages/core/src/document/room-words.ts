import { canonicalize } from "./canonical.js";
import { ANY_RECORD, type AppRooms, type RoomDeclaration } from "../rooms/shape.js";

/*
 * AN APP'S ROOMS, SAID (Graview HQ feature:f-rooms-edit-ops-and-diff): a room
 * added, changed or taken away, in the one set of words `add-room`,
 * `set-room` and `remove-room` say and `diffDocuments` says of the same
 * change however it was made, a JSON patch on `rooms` included. A room
 * changed keeps what was said in it; one taken away takes it with it.
 */

const titled = (room: { readonly title?: unknown } | undefined, id: string): string => `“${typeof room?.title === "string" ? room.title : id}”`;
const roles = (list: readonly string[] | undefined): string => (list ?? []).map((role) => `“${role}”`).join(", ");

/** What a room is: one for the whole app, a thread on each record of a kind, or on any record. */
const whereSaid = (room: RoomDeclaration): string =>
  room.about === undefined ? (room.to === "owners" ? "where each conversation is between whoever began it and the app's owners" : "where the app's people talk") : room.about === ANY_RECORD ? "a thread on any record" : `a thread on each ${room.about.replace(/-/g, " ")}`;

/** A room made. */
export const roomAddedSentence = (id: string, room: RoomDeclaration): string => `A new room, ${titled(room, id)}, ${whereSaid(room)}${room.read ? `, read by ${roles(room.read)}` : ""}.`;

/** The parts of a room a change moved, in words. */
const PARTS: readonly (readonly [keyof RoomDeclaration, string])[] = [
  ["title", "its title"],
  ["description", "what it says it is for"],
  ["about", "what it is a thread on"],
  ["to", "whom it is to"],
  ["read", "who reads it"],
  ["post", "who posts in it"],
  ["moderate", "who removes anybody's message"],
  ["mentions", "whether a mention tells the person named"],
];
/** A part as it is read: a mention tells unless a room says false. */
const asRead = (room: RoomDeclaration, key: keyof RoomDeclaration): unknown => (key === "mentions" ? room.mentions !== false : (room[key] ?? null));

/** A room changed: each part that moved, and that what was said in it is kept. */
export function roomChangedSentence(id: string, was: RoomDeclaration, now: RoomDeclaration): string {
  const moved = PARTS.filter(([key]) => canonicalize(asRead(was, key)) !== canonicalize(asRead(now, key))).map(([, words]) => words);
  if (moved.length === 0) return `The room ${titled(was, id)} stays as it was.`;
  const retitled = was.title !== now.title ? `, now ${titled(now, id)},` : "";
  const list = moved.length > 1 ? `${moved.slice(0, -1).join(", ")} and ${moved.at(-1)}` : moved[0];
  // What it threads on, or whom it is to, moved: what was said is kept, and shown where the room now threads.
  const kept = was.about !== now.about || was.to !== now.to ? "what was said in it is kept, and shown only where the room now is" : "what was said in it is kept";
  return `The room ${titled(was, id)}${retitled} changes ${list}; ${kept}.`;
}

/** A room taken away, and what was said in it with it. */
export const roomRemovedSentence = (id: string, room: RoomDeclaration | undefined): string => `The room ${titled(room, id)} is removed, and what was said in it with it.`;

/** Each room a change adds, changes or takes away, and the ids of those it takes away. */
export function roomSentences(before: AppRooms | undefined, after: AppRooms | undefined): { readonly sentences: string[]; readonly removed: string[] } {
  const sentences: string[] = [];
  const removed: string[] = [];
  for (const id of new Set([...Object.keys(after ?? {}), ...Object.keys(before ?? {})])) {
    const [was, now] = [before?.[id], after?.[id]];
    if (canonicalize(was ?? null) === canonicalize(now ?? null)) continue;
    if (!was) sentences.push(roomAddedSentence(id, now!));
    else if (!now) {
      removed.push(id);
      sentences.push(roomRemovedSentence(id, was));
    } else sentences.push(roomChangedSentence(id, was, now));
  }
  return { sentences, removed };
}
