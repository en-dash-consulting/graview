import type { GraviewApp } from "../app.js";
import type { AnySchema } from "../schema/schema.js";
import { ownerRolesOfFolded, unfoldedApp } from "./kind.js";
import type { Policy, Principal } from "../permissions/types.js";
import { accountAsker, actingAs, isLinkVisitor, isSystem, rolesListed, servedAsker, visitorAskerOf } from "../permissions/policy.js";
import type { TalkSettings } from "./talk-shape.js";
import { isFrameworkRoom, mayReadRoom, MESSAGE_KIND, roomKey, rolesMayPostIn, type AppRooms, type MessageRecord, type RoomDeclaration } from "./shape.js";
import { own, nameTable, plainData } from "../own.js";
import { reaches, type Mentionable } from "./mentions.js";

export { mentionablesOf, type Mentionable } from "./mentions.js";

/*
 * READING AN APP'S ROOMS (Graview HQ feature:f-chat-rooms): each with its
 * defaults, the thread a record has, what was said in a room as a seat is
 * served it, what a person has not read, and whom a message mentions. Pure:
 * every one reads the graph it is handed, so handed the seat's view
 * (`store.seenBy(principal).graph`) it says only what that seat may see.
 */

/** A room with what it leaves unsaid said: its address word, and whether it reads mentions. */
export interface ResolvedRoom extends RoomDeclaration {
  readonly id: string;
  readonly mentions: boolean;
}

/** Every room an app declares, in the order it declares them. */
export function roomsOf(app: Pick<GraviewApp<AnySchema>, "rooms">): readonly ResolvedRoom[] {
  return Object.entries(unfoldedApp(app).rooms ?? {}).map(([id, room]) => ({ ...room, id, mentions: room.mentions !== false }));
}

/** The app-wide rooms: about no one record, each a place of its own. */
export const appRooms = (app: Pick<GraviewApp<AnySchema>, "rooms">): readonly ResolvedRoom[] => roomsOf(app).filter((room) => !room.about);

/** The threads a record has: each room declared `about` its kind. */
export function threadsOf(app: Pick<GraviewApp<AnySchema>, "rooms">, record: { readonly kind: string } | undefined): readonly ResolvedRoom[] {
  return record ? roomsOf(app).filter((room) => room.about === record.kind) : [];
}

/** The thread a record has — the first room declared `about` its kind — or none. */
export const threadOf = (app: Pick<GraviewApp<AnySchema>, "rooms">, record: { readonly kind: string } | undefined): ResolvedRoom | undefined => threadsOf(app, record)[0];

export { mayReadRoom } from "./shape.js";

/**
 * Whether a seat holding these roles may post in a room: its `post`, else
 * its `read`, else anybody. A visitor where the host supplied talk
 * (`asVisitor`, the host's `talkOfSchema`) only in a room to the owners, and
 * only where the host lets visitors in (Graview HQ feature:f-talk-to-the-app).
 */
export function mayPostIn(room: RoomDeclaration, roles: readonly string[] | undefined, asVisitor?: TalkSettings): boolean {
  if (asVisitor) return asVisitor.visitors === "limited" && room.to === "owners";
  return rolesMayPostIn(room, roles);
}

/** Whether a seat is somebody who never joined the app: a visitor, the shared signed-out seat, or an agent acting for either. */
export const isVisitorPrincipal = (seat: Principal | undefined): boolean =>
  seat !== undefined && (seat.kind === "visitor" || seat.shared === true || seat.onBehalfOf?.kind === "visitor" || seat.onBehalfOf?.shared === true);

/** Whether Talk holds a seat to its visitor limits (`talk.visitors`): a visitor (`isVisitorPrincipal`), or a person on a link who is not a member (`Principal.linkVisitor`). */
export const talksAsVisitor = (seat: Principal | undefined): boolean => isVisitorPrincipal(seat) || isLinkVisitor(seat);

/**
 * WHETHER A SEAT MAY ATTACH PICTURES TO WHAT IT SAYS (Graview HQ
 * feature:f-chat-pictures): anybody who joined the app, wherever they may
 * post; a visitor only where the owner allowed it (`talk.visitorPictures`).
 * `post-message` holds to the same, so a composer offers only what the act
 * takes.
 */
export const mayAttachPictures = (seat: Principal | undefined, talk: TalkSettings | undefined): boolean => !talksAsVisitor(seat) || talk?.visitorPictures === true;

/** A message in a few words, for a line that names it: its words, else what it carries ("A picture", "3 pictures"), else that it was removed. */
export function messageGist(message: Pick<MessageRecord, "body" | "pictures" | "removed">): string {
  if (message.removed) return "This message was removed.";
  if (message.body.trim() !== "") return message.body;
  const pictures = message.pictures?.length ?? 0;
  return pictures === 0 ? "" : pictures === 1 ? "A picture" : `${pictures} pictures`;
}

/**
 * WHETHER A SEAT ANSWERS THE APP'S REQUESTS: the host's own seat, or one of
 * the app's owners (`ownerRolesOf`) who joined the app — the seats
 * `graview:set-request-status` admits. Never a visitor or a person on a
 * link who is not a member (`talksAsVisitor`), whatever roles they hold,
 * and never a member who is no owner. Read with the app's policy or the
 * store's, the framework's own grants set aside. What a host's request
 * actions (`RequestAction`) are drawn to.
 */
export function answersRequests(seat: Principal | undefined, policy: Policy | undefined): boolean {
  if (seat === undefined) return false;
  if (isSystem(seat)) return true;
  if (talksAsVisitor(seat)) return false;
  const owners = ownerRolesOfFolded(policy);
  // An agent's roles bounded by the person it acts for, as the act bounds them.
  const roles = actingAs(seat).roles ?? [];
  return owners === "*" || owners.some((role) => roles.includes(role));
}

/**
 * Whether a reader is shown a message of a room to the owners (`to:
 * "owners"`): whoever began its conversation, or one of the app's editors
 * (`editorRolesOf`) who joined the app — never a visitor, nor a person on a
 * link who is not a member (`Principal.linkVisitor`), whatever their roles. Its store's sight says it again; this holds the same on
 * a page handed the whole graph. A message of any other room is shown.
 */
export function mayReadToOwners(room: RoomDeclaration | undefined, message: Pick<MessageRecord, "asker" | "hidden">, reader: TalkSeat | Principal, editors: readonly string[] | "*"): boolean {
  if (room?.to !== "owners") return true;
  // Held back by its host (`graview:hide-message`): shown to nobody, whoever began it and the owners alike.
  if (message.hidden === true) return false;
  const seat = seatOf(reader);
  const asker = askerSeenAs(seat);
  if (asker !== undefined && servedAsker(message.asker) === asker) return true;
  if (seat.visitor || seat.linkVisitor) return false;
  return editors === "*" || rolesOf(reader).some((role) => editors.includes(role));
}

/**
 * Whether a reader is shown a message of a conversation shared with the
 * app's editors (`shared: "editors"`): whoever asked it, or one of the
 * app's editors (`editorRolesOf`) who joined the app — never a visitor, nor
 * a person on a link who is not a member (`Principal.linkVisitor`),
 * whatever their roles. Its store's sight says it again; this holds the
 * same on a page handed the whole graph. Any other message is shown.
 */
export function mayReadShared(message: Pick<MessageRecord, "asker" | "shared">, reader: TalkSeat | Principal, editors: readonly string[] | "*"): boolean {
  if (message.shared !== "editors") return true;
  const seat = seatOf(reader);
  const asker = askerSeenAs(seat);
  if (message.asker !== undefined && (servedAsker(message.asker) === asker || (!seat.visitor && servedAsker(message.asker) === actingFor(reader)))) return true;
  if (seat.visitor || seat.linkVisitor) return false;
  return editors === "*" || rolesOf(reader).some((role) => editors.includes(role));
}

/** Whom an agent reader acts for: its person's id, whose own conversations it reads. */
const actingFor = (reader: TalkSeat | Principal): string | undefined => ("kind" in reader && typeof reader.kind === "string" ? accountAsker((reader as Principal).onBehalfOf?.id) : undefined);

/** Whether a reader is kept from some conversation shared with the app's editors (`mayReadShared`). */
const keptFromShared = (reader: TalkSeat | Principal, editors: readonly string[] | "*"): boolean => {
  const seat = seatOf(reader);
  return seat.visitor !== undefined || seat.linkVisitor === true || (editors !== "*" && !rolesOf(reader).some((role) => editors.includes(role)));
};

/**
 * A GRAPH'S TALK AS A READER IS SHOWN IT: the graph with the messages of a
 * room to the owners left out where the reader neither began their
 * conversation nor is one of the app's editors (`mayReadToOwners`), and
 * those of a conversation shared with the app's editors where the reader
 * neither asked it nor is one of them (`mayReadShared`). Every other
 * record, and every other room's messages, as handed.
 */
export function talkSeenBy<G extends { nodesOfKind(kind: string): readonly unknown[] }>(graph: G, rooms: AppRooms | undefined, reader: TalkSeat | Principal, editors: readonly string[] | "*"): G {
  const owners = Object.entries(rooms ?? {}).filter(([, room]) => room.to === "owners");
  if (owners.length === 0 && !keptFromShared(reader, editors)) return graph;
  const shown = (message: MessageRecord) => mayReadToOwners(rooms?.[message.room], message, reader, editors) && mayReadShared(message, reader, editors);
  return new Proxy(graph, {
    get(target, key, receiver) {
      if (key === "nodesOfKind") return (kind: string) => (kind === MESSAGE_KIND ? (target.nodesOfKind(kind) as MessageRecord[]).filter(shown) : target.nodesOfKind(kind));
      if (key === "getNode" && typeof (target as { getNode?: unknown }).getNode === "function") {
        return (id: string) => {
          const node = (target as unknown as { getNode(id: string): unknown }).getNode(id) as MessageRecord | undefined;
          return node && node.kind === MESSAGE_KIND && !shown(node) ? undefined : node;
        };
      }
      const value = Reflect.get(target, key, receiver) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}

/** Whether a seat may remove a message: its own, or anybody's for a role the room lets moderate — in a room to the owners, only somebody who joined the app. */
export function mayRemove(room: RoomDeclaration | undefined, message: MessageRecord, seat: TalkSeat): boolean {
  if (message.removed) return false;
  if (tendedBy(message, seat)) return true;
  if (room?.to === "owners" && (seat.visitor || seat.linkVisitor)) return false;
  return room?.moderate !== undefined && rolesListed(seat.roles).some((role) => room.moderate!.includes(role));
}

/**
 * WHETHER A SEAT MAY RESOLVE OR REOPEN A THREAD (Graview HQ
 * feature:f-resolve-a-chat-thread), by the message it began with: its
 * author, or a role the room lets moderate — the seats `remove-message`
 * lets take out anybody's message there. A thread in a room to the owners
 * is a request or a report, whose status says where it stands
 * (`graview:set-request-status`), and is never resolved; nor is a
 * conversation with the AI.
 */
export function mayResolve(room: RoomDeclaration | undefined, opener: MessageRecord, seat: TalkSeat): boolean {
  if (room === undefined || room.to === "owners" || isFrameworkRoom(opener.room)) return false;
  if (tendedBy(opener, seat)) return true;
  return room.moderate !== undefined && rolesListed(seat.roles).some((role) => room.moderate!.includes(role));
}

/** Whether a thread is resolved: the message it began with says when (`resolvedAt`). */
export const isResolved = (opener: Pick<MessageRecord, "resolvedAt">): boolean => opener.resolvedAt !== undefined;

/** Whether a thread is archived, set aside whole (`graview:archive-thread`): the message it began with says when (`archivedAt`). Whoever may resolve it may archive it (`mayResolve`). */
export const isThreadArchived = (opener: Pick<MessageRecord, "archivedAt">): boolean => opener.archivedAt !== undefined;

/**
 * WHO SAID A MESSAGE, IN WORDS (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as,
 * feature:f-person-tends-their-agents-threads): an agent's post as its
 * persona's name, or its own, and whose it is — "Desk, for Nick",
 * "Claude Code, for Nick" — said the same wherever a message is drawn; a
 * person's as their name. `name` is the author's name where the page knows
 * it better (their record's), for a person's post.
 */
export function speakerOf(message: Pick<MessageRecord, "author" | "authorName" | "authorKind" | "forName" | "personaName">, name?: string): string {
  const said = message.personaName ?? (message.authorKind === "agent" ? message.authorName : name ?? message.authorName) ?? name ?? "Someone";
  if (message.authorKind !== "agent" || !message.forName || said.includes(message.forName)) return said;
  return `${said}, for ${message.forName}`;
}

/** Whether a thread is out of the room's open threads and its unread counts: resolved, or archived. */
export const isSetAside = (opener: Pick<MessageRecord, "resolvedAt" | "archivedAt">): boolean => isResolved(opener) || isThreadArchived(opener);

/** Whether a seat may edit a message: its own, and not removed. */
export const mayEdit = (message: MessageRecord, seat: TalkSeat): boolean => !message.removed && saidBy(message, seat);

/** A seat as talk reads it: its id and roles, and — for a visitor — the one visitor it is (`visitorAskerOf`, `talkSeatOf`). */
export interface TalkSeat {
  readonly id?: string | undefined;
  readonly roles?: readonly string[] | undefined;
  /** For a visitor: whom their own talk is kept under. A visitor without one has said nothing that is theirs. */
  readonly visitor?: { readonly asker: string | undefined };
  /** On a link and not a member (`Principal.linkVisitor`): a visitor to Talk whatever its roles, its own talk kept under its own account. */
  readonly linkVisitor?: true;
  /** An agent's seat: it tends only what it said itself, never what another agent said for the same person. */
  readonly agent?: true;
}

/** Whether a message is the seat's own: said by it — and, for a visitor, kept under that one visitor. */
const saidBy = (message: MessageRecord, seat: TalkSeat): boolean =>
  seat.id !== undefined && message.author === seat.id && (seat.visitor === undefined || (seat.visitor.asker !== undefined && servedAsker(message.asker) === seat.visitor.asker));

/**
 * WHETHER A SEAT TENDS A MESSAGE (Graview HQ
 * feature:f-person-tends-their-agents-threads): its own, or — for a person
 * who joined the app — one their own agent said for them (`onBehalfOf`, as
 * the host said whom the agent acts for). What resolving, archiving and
 * removing read; editing reads only `saidBy`: a person never rewrites their
 * agent's words.
 */
const tendedBy = (message: MessageRecord, seat: TalkSeat): boolean =>
  saidBy(message, seat) || (seat.id !== undefined && !seat.agent && seat.visitor === undefined && seat.linkVisitor !== true && message.authorKind === "agent" && message.onBehalfOf === seat.id);

/**
 * WHO A SEAT IS IN TALK (Graview HQ feature:f-talk-visitor-asker-per-visitor):
 * its id and roles, and for a visitor the one visitor behind it, so a page
 * shows each visitor of a shared seat their own requests and no other's.
 */
export function talkSeatOf(principal: Principal | undefined): TalkSeat {
  if (!principal) return {};
  return {
    ...(principal.id !== undefined ? { id: principal.id } : {}),
    ...(principal.roles ? { roles: principal.roles } : {}),
    ...(isVisitorPrincipal(principal) ? { visitor: { asker: visitorAskerOf(principal) } } : {}),
    ...(isLinkVisitor(principal) ? { linkVisitor: true as const } : {}),
    ...(principal.kind === "agent" ? { agent: true as const } : {}),
  };
}

/** Whom a seat's own conversations are kept under: a visitor's one visitor (none, for a shared seat naming none), else its id. */
export const askerSeenAs = (seat: TalkSeat): string | undefined => (seat.visitor ? seat.visitor.asker : accountAsker(seat.id));

/** The order messages are read in: when they were said, and by id where two were said at once. */
const inOrder = (a: MessageRecord, b: MessageRecord): number => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Every message a graph holds, in the order they were said. */
export function allMessages(graph: { nodesOfKind(kind: string): readonly unknown[] }): readonly MessageRecord[] {
  return (graph.nodesOfKind(MESSAGE_KIND) as unknown as MessageRecord[]).slice().sort(inOrder);
}

/** What was said in a room — or, with `about`, in the thread on that record — in the order it was said. */
export function messagesIn(graph: { nodesOfKind(kind: string): readonly unknown[] }, room: string, about?: string): readonly MessageRecord[] {
  return allMessages(graph).filter((message) => message.room === room && (message.about ?? undefined) === (about ?? undefined));
}

const WORD = /[\p{L}\p{N}_'-]/u;

/**
 * WHOM A MESSAGE MENTIONS: each person named after an `@` — their whole
 * name, or the first word of it where only one person's name begins so —
 * case aside, each once, in the order they are first named. A word that
 * names nobody, or two people at once, mentions nobody.
 */
export function mentionsIn(body: string, people: readonly Mentionable[]): readonly string[] {
  const found: string[] = [];
  const lower = body.toLowerCase();
  const firsts = new Map<string, string[]>();
  // A first name alone names a person, never an agent or a marked record: "@Nora" stays Nora's when "Nora's Bakery" is added.
  for (const person of people.filter((one) => one.group === undefined || one.group === "people")) {
    const first = person.name.split(/\s+/)[0]!.toLowerCase();
    firsts.set(first, [...(firsts.get(first) ?? []), person.id]);
  }
  for (let at = lower.indexOf("@"); at >= 0; at = lower.indexOf("@", at + 1)) {
    if (at > 0 && WORD.test(lower[at - 1]!)) continue;
    const rest = lower.slice(at + 1);
    // The longest whole name first, so "@Sam Rivera" is Sam Rivera before it is anybody called Sam.
    const whole = people
      .filter((person) => rest.startsWith(person.name.toLowerCase()) && !WORD.test(rest[person.name.length] ?? " "))
      .sort((a, b) => b.name.length - a.name.length)[0];
    const word = /^[\p{L}\p{N}_'-]+/u.exec(rest)?.[0];
    const id = whole?.id ?? (word && firsts.get(word)?.length === 1 ? firsts.get(word)![0] : undefined);
    if (id !== undefined && !found.includes(id)) found.push(id);
  }
  return found;
}

/** Where a person has read up to, by room (`roomKey`): the instant of the last message they have seen there. */
export type ReadUpTo = Readonly<Record<string, string>>;

/** What a person has not read: in all, by room or thread, by the thread of replies under one message, and how many of those name them. */
export interface Unread {
  readonly total: number;
  readonly mentions: number;
  /** By room or record thread (`roomKey`): every unread message there, replies included — what the bell counts. */
  readonly byRoom: Readonly<Record<string, number>>;
  /** By room or record thread (`roomKey`): the unread messages there that name the person. */
  readonly mentionsByRoom: Readonly<Record<string, number>>;
  /** By the replies under one message (`threadKey`): the unread replies in each. */
  readonly byThread: Readonly<Record<string, number>>;
  /** By the replies under one message (`threadKey`): the unread replies in each that name the person. */
  readonly mentionsByThread: Readonly<Record<string, number>>;
}

/*
 * REPLIES (Graview HQ feature:f-chat-threads-and-plain-words). A message
 * that answers another (`replyTo`) is filed under the message that began
 * its thread: one level deep, as a reply to a reply is filed under the
 * first message, never under the reply. A reply whose message is not
 * there — not served to this reader, or in another room — stands on its
 * own.
 */

/** Where the replies under one message are read up to: its room's key (`roomKey`) and the message they hang from. */
export const threadKey = (room: string, about: string | undefined, root: string): string => `${roomKey(room, about)}#${root}`;

/** The message a message's thread begins with: itself, or the first message the chain of answers it is part of goes back to, in its own room or thread. */
export function threadRootOf(message: MessageRecord, byId: ReadonlyMap<string, MessageRecord>): string {
  let at = message;
  const seen = new Set<string>([at.id]);
  while (at.replyTo !== undefined) {
    const answered = byId.get(at.replyTo);
    if (!answered || answered.room !== at.room || (answered.about ?? undefined) !== (at.about ?? undefined) || seen.has(answered.id)) break;
    seen.add(answered.id);
    at = answered;
  }
  return at.id;
}

/** One message and the replies filed under it, in the order they were said. */
export interface MessageThread {
  readonly root: MessageRecord;
  readonly replies: readonly MessageRecord[];
  /** When the thread was last added to: its last reply, or the message itself. */
  readonly lastAt: string;
}

/** Messages folded into threads: each message that answers none (or one not here) with the replies under it, in the order the threads began. */
export function threadsIn(messages: readonly MessageRecord[]): readonly MessageThread[] {
  const byId = new Map(messages.map((message) => [message.id, message] as const));
  const replies = new Map<string, MessageRecord[]>();
  const roots: MessageRecord[] = [];
  for (const message of [...messages].sort(inOrder)) {
    const root = threadRootOf(message, byId);
    if (root === message.id) roots.push(message);
    else {
      const under = replies.get(root);
      if (under) under.push(message);
      else replies.set(root, [message]);
    }
  }
  return roots.map((root) => {
    const under = replies.get(root.id) ?? [];
    return { root, replies: under, lastAt: under.at(-1)?.at ?? root.at };
  });
}

/**
 * WHAT A PERSON HAS NOT READ: every message in a room or thread after
 * where they read up to there, said by somebody else and not removed —
 * counted in all, by room (`roomKey`), and those that mention them.
 * Handed the graph as they are served it, it counts only what they may
 * read. A room they never opened counts from its first message. A reply
 * is read once its own thread is (`threadKey`), never by the room read
 * past it, and is counted by thread as well (`byThread`).
 */
export function unreadFor(person: string | undefined, graph: { nodesOfKind(kind: string): readonly unknown[] }, readUpTo: ReadUpTo, people: readonly Mentionable[] = []): Unread {
  const byRoom = nameTable<number>();
  const byThread = nameTable<number>();
  const mentionsByRoom = nameTable<number>();
  const mentionsByThread = nameTable<number>();
  let total = 0;
  let mentions = 0;
  const every = allMessages(graph);
  const byId = new Map(every.map((message) => [message.id, message] as const));
  for (const message of every) {
    if (message.removed || (person !== undefined && message.author === person)) continue;
    const key = roomKey(message.room, message.about);
    const root = threadRootOf(message, byId);
    // A resolved thread is folded away, and counts as nothing new (Graview HQ feature:f-resolve-a-chat-thread); a reply reopens it.
    if (isSetAside(byId.get(root) ?? message)) continue;
    const thread = root === message.id ? undefined : threadKey(message.room, message.about, root);
    const read = own(readUpTo, thread ?? key);
    if (read !== undefined && message.at <= read) continue;
    byRoom[key] = (own(byRoom, key) ?? 0) + 1;
    total++;
    const named = reaches(mentionsIn(message.body, people), people, person);
    if (named) {
      mentions++;
      mentionsByRoom[key] = (own(mentionsByRoom, key) ?? 0) + 1;
    }
    if (thread !== undefined) {
      byThread[thread] = (own(byThread, thread) ?? 0) + 1;
      if (named) mentionsByThread[thread] = (own(mentionsByThread, thread) ?? 0) + 1;
    }
  }
  // Counted by name here, handed out as plain data.
  return { total, mentions, byRoom: plainData(byRoom), mentionsByRoom: plainData(mentionsByRoom), byThread: plainData(byThread), mentionsByThread: plainData(mentionsByThread) };
}

/** A room's address word, said as words, for a room the app does not declare (one of the framework's own): "inline-ai" is "Inline AI". */
export function roomWords(room: string): string {
  const said = room.replace(/^(graview:|~)/, "").replace(/[-_:.]+/g, " ").trim();
  if (said === "") return "Conversation";
  return said.charAt(0).toUpperCase() + said.slice(1).replace(/\b(ai|ui)\b/gi, (word) => word.toUpperCase());
}

/**
 * ONE CONVERSATION: a room for the whole app, or the thread on one record
 * — what a person sees in the list of every conversation they may read.
 */
export interface Conversation {
  /** Where its messages are (`roomKey`). */
  readonly key: string;
  readonly room: string;
  /** The record it is about; none for a room for the whole app. */
  readonly about?: string;
  /** The room's title: as the app declares it, else as the framework names its own room, else its address word in words. */
  readonly title: string;
  /** Whether the app declares the room (else it is one of the framework's own). */
  readonly declared: boolean;
  /** What is said there and not removed. */
  readonly messages: number;
  /** How many threads of replies it holds. */
  readonly threads: number;
  /** The last message said there, not removed. */
  readonly last: MessageRecord;
  readonly lastAt: string;
  /** What the person has not read there, and how many of those name them. */
  readonly unread: number;
  readonly mentions: number;
}

export interface ConversationsOptions {
  /** The rooms the app declares, as `roomsOf` resolves them: a room a seat may not read by its roles is left out. */
  readonly rooms?: readonly ResolvedRoom[];
  /** Who is reading, by id and roles: their own messages are never unread. */
  readonly person?: string;
  /** Whom the reader's own conversations with the AI are kept under, where it is not `person`: a visitor's one visitor (`askerSeenAs`). */
  readonly asker?: string | undefined;
  readonly roles?: readonly string[];
  readonly readUpTo?: ReadUpTo;
  readonly people?: readonly Mentionable[];
  /** The title of a room the app does not declare — one of the framework's own. Unsaid, or saying nothing, its address word in words (`roomWords`). */
  readonly titleOf?: (room: string) => string | undefined;
}

/**
 * EVERY CONVERSATION IN THE GRAPH AS HANDED, newest activity first: each
 * room and each record's thread with something said and not removed in
 * it — whatever room it is, declared by the app or kept by the framework —
 * with what the reader has not read there. Handed the graph a seat is
 * served, it lists only what that seat may read.
 */
export function conversationsOf(graph: { nodesOfKind(kind: string): readonly unknown[] }, options: ConversationsOptions = {}): readonly Conversation[] {
  const declared = new Map((options.rooms ?? []).map((room) => [room.id, room] as const));
  const unread = unreadFor(options.person, graph, options.readUpTo ?? {}, options.people ?? []);
  const groups = new Map<string, MessageRecord[]>();
  for (const message of allMessages(graph)) {
    const room = declared.get(message.room);
    if (room && !mayReadRoom(room, options.roles)) continue;
    if (!mayReadAiTurn(message, "asker" in options ? options.asker : options.person)) continue;
    const key = roomKey(message.room, message.about);
    const group = groups.get(key);
    if (group) group.push(message);
    else groups.set(key, [message]);
  }
  const out: Conversation[] = [];
  for (const [key, messages] of groups) {
    const kept = messages.filter((one) => !one.removed);
    const last = kept.at(-1);
    if (!last) continue;
    const room = declared.get(last.room);
    out.push({
      key,
      room: last.room,
      ...(last.about !== undefined ? { about: last.about } : {}),
      title: room?.title ?? options.titleOf?.(last.room) ?? roomWords(last.room),
      declared: room !== undefined,
      messages: kept.length,
      threads: threadsIn(messages).filter((thread) => thread.replies.some((one) => !one.removed)).length,
      last,
      lastAt: last.at,
      unread: own(unread.byRoom, key) ?? 0,
      mentions: own(unread.mentionsByRoom, key) ?? 0,
    });
  }
  return out.sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : a.key < b.key ? -1 : 1));
}

/**
 * WHETHER A READER IS SHOWN A MESSAGE OF A CONVERSATION WITH THE AI: its
 * asker, or anybody once it is shared. A host serves a seat only what its
 * sight lets it see; this holds the same on a page handed the whole graph.
 * A message of a room the app declares is always shown here.
 */
export const mayReadAiTurn = (message: Pick<MessageRecord, "room" | "asker" | "shared">, person: string | undefined): boolean =>
  !isFrameworkRoom(message.room) || message.shared !== undefined || (person !== undefined && servedAsker(message.asker) === person);

/** How much is said about each record, in every room and thread: its messages not removed, by the record's id — what a talk badge on the record counts; a conversation with the AI only for its asker, or once shared. */
export function talkAbout(graph: { nodesOfKind(kind: string): readonly unknown[] }, options: { readonly person?: string } = {}): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const message of graph.nodesOfKind(MESSAGE_KIND) as unknown as MessageRecord[]) {
    if (message.removed || message.about === undefined || !mayReadAiTurn(message, options.person)) continue;
    counts.set(message.about, (counts.get(message.about) ?? 0) + 1);
  }
  return counts;
}

/** The read-up-to markers a host kept for a person (`ViewerState.read(ROOMS_READ_STATE)`), only the ones that read as instants. */
export function readUpToOf(kept: Readonly<Record<string, string>> | undefined): ReadUpTo {
  return Object.fromEntries(Object.entries(kept ?? {}).filter(([, at]) => typeof at === "string" && !Number.isNaN(Date.parse(at))));
}

/** Whether rooms are declared at all: the one question a page asks before it fetches any of this. */
export const hasRooms = (app: Pick<GraviewApp<AnySchema>, "rooms">): boolean => Object.keys(unfoldedApp(app).rooms ?? {}).length > 0;

export type { AppRooms };

/** A reader as talk reads it: a principal as `talkSeatOf` says it, or a seat said already. */
const seatOf = (reader: TalkSeat | Principal): TalkSeat => ("kind" in reader && typeof reader.kind === "string" ? talkSeatOf(reader) : (reader as TalkSeat));

/** The roles a reader reads with: an agent's bounded by its person's (`actingAs`), as the store's sight judges it; a seat said already, its own. */
const rolesOf = (reader: TalkSeat | Principal): readonly string[] => ("kind" in reader && typeof reader.kind === "string" ? actingAs(reader as Principal).roles : reader.roles) ?? [];
