import { excerpt, labelOf, recordPath, roomsOn, type AnySchema, type Person, type Principal, type Store } from "@graview/core";
import { saidByReader } from "./asker-of-reader.js";
import { editorRolesOf, isSetAside, threadRootOf, mentionablesOf, mentionsIn, reaches, messageGist, messagesIn, roomsOf, speakerOf, talkSeenBy, unreadFor, mayReadRoom } from "@graview/core/rooms";

/*
 * WHAT IS NEW IN THE ROOMS, AS THE BELL SAYS IT (Graview HQ
 * feature:f-chat-rooms): one notice a room or thread with something this
 * person has not read — "2 new in Household", with the last thing said —
 * an Update with the bell's dot, and a notice that Needs you, counted on
 * the bell, where somebody named you. Fetched once the app has rooms.
 */

export interface RoomNotice {
  readonly id: string;
  readonly title: string;
  readonly body?: string;
  readonly at?: string;
  /** Where it opens, on the routed face: `/~rooms/<room>`, or the record's own page. */
  readonly path: string;
  readonly read: false;
  readonly needs?: true;
}

/** What is new for this person; `members` is the directory the host handed the page, named where the app declares no people. */
export function roomNotices(store: Store<AnySchema>, principal: Principal, readUpTo: Readonly<Record<string, string>>, members?: readonly Person[]): readonly RoomNotice[] {
  // Nothing on the bell where the host turned chat off (Graview HQ feature:f-host-turns-chat-off).
  const declared = roomsOn(store);
  if (!declared) return [];
  const rooms = roomsOf({ rooms: declared }).filter((room) => mayReadRoom(room, principal.roles));
  // A conversation with the owners counted only for whoever began it and the owners (Graview HQ feature:f-talk-to-the-app).
  const graph = talkSeenBy(store.graph, declared, principal, editorRolesOf(store.policy)) as never;
  const people = mentionablesOf(graph, store.schema, { people: members });
  const unread = unreadFor(principal.id, graph, readUpTo, people);
  const out: RoomNotice[] = [];
  for (const [key, count] of Object.entries(unread.byRoom)) {
    const at = key.indexOf("@");
    const roomId = at < 0 ? key : key.slice(0, at);
    const about = at < 0 ? undefined : key.slice(at + 1);
    const room = rooms.find((one) => one.id === roomId);
    if (!room) continue;
    const every = messagesIn(graph, roomId, about);
    const byId = new Map(every.map((one) => [one.id, one] as const));
    // What a resolved thread holds is folded away, as the count it is not in (Graview HQ feature:f-resolve-a-chat-thread).
    const messages = every.filter((one) => !one.removed && !isSetAside(byId.get(threadRootOf(one, byId)) ?? one));
    const last = messages.at(-1);
    const fresh = messages.filter((one) => !saidByReader(one, principal) && (readUpTo[key] === undefined || one.at > readUpTo[key]!));
    // Named, or reached by what was named: a persona they own while nobody acts as it, a role they hold (Graview HQ feature:f-mention-any-marked-kind-and-act-as).
    const namesThem = (body: string) => reaches(mentionsIn(body, people), people, principal.id);
    const named = principal.id !== undefined && fresh.some((one) => namesThem(one.body));
    const record = about ? store.graph.getNode(about) : undefined;
    if (about && !record) continue;
    const where = record ? `“${labelOf(store.schema.tryDefinition(record.kind as string) as never, record as never)}”` : room.title;
    // An agent as its persona or itself, and whose it is: "Desk, for Nick" (`speakerOf`).
    const who = (author: string) => {
      const said = [...messages].reverse().find((one) => one.author === author);
      return said ? speakerOf(said, people.find((one) => one.id === author)?.name) : (people.find((one) => one.id === author)?.name ?? "Someone");
    };
    out.push({
      id: `room:${key}`,
      title: named ? `${who(fresh.find((one) => namesThem(one.body))!.author)} mentioned you in ${where}` : `${count} new in ${where}`,
      ...(last ? { body: `${who(last.author)}: ${excerpt(messageGist(last), 90)}`, at: last.at } : {}),
      path: record ? recordPath(store.schema, record.kind as string, record.id) : `/~rooms/${roomId}`,
      read: false,
      ...(named ? { needs: true as const } : {}),
    });
  }
  return out.sort((a, b) => (a.at ?? "") < (b.at ?? "") ? 1 : -1);
}
