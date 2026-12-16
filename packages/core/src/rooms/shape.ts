import type { FileValue } from "../schema/files.js";

/**
 * ROOMS: WHERE THE PEOPLE IN AN APP TALK TO EACH OTHER (Graview HQ
 * feature:f-chat-rooms).
 *
 *   rooms: {
 *     household: { title: "Household" },
 *     "task-talk": { title: "Comments", about: "task", mentions: true },
 *   }
 *
 * A room is declared, as a workflow is: by its address word, with a title.
 * Without `about` it is one room for the whole app; with `about: "<kind>"`
 * it is a thread on each record of that kind, drawn beside the record's
 * page. `read` and `post` name the roles that may read it and post in it,
 * and default to whoever may see the app (or the record, for a thread);
 * `moderate` names the roles that may remove anybody's message, where
 * everybody else removes only their own. `mentions` (on unless false)
 * reads `@Name` in a message as a person of the app, who is told.
 *
 * What is said in a room is a record of the framework's own kind,
 * `message` (`MESSAGE_KIND`), made, changed and removed by three acts the
 * framework adds to an app that declares a room (`post-message`,
 * `edit-message`, `remove-message`) — so sight, roles, history and undo
 * hold of a message as of any record, and an agent's seat has the acts as
 * tools. The same shape in a document (`rooms`) and in
 * `defineApp({ rooms })`; `graview check` holds each to the declaration
 * (`room-*`); `@graview/core/rooms` reads them (`roomsOf`, `threadOf`,
 * `messagesIn`, `unreadFor`, `mentionsIn`).
 */

/** One room, by its address word in `rooms`. */
export interface RoomDeclaration {
  /** What the room is called, on its page and in the bar: "Household", "Comments". */
  readonly title: string;
  /** A sentence under the title: what the room is for. */
  readonly description?: string;
  /**
   * A thread on each record of this kind, rather than one room for the whole
   * app. `"*"`: a thread on any record of a kind that has no thread of its
   * own (`threadRoomsFor`) — what the host's standard set brings
   * (`talk`, Graview HQ feature:f-talk-to-the-app).
   */
  readonly about?: string;
  /** The roles that may read it. Unsaid, whoever may see the app (or the record, for a thread). */
  readonly read?: readonly string[];
  /** The roles that may post in it. Unsaid, whoever may read it. */
  readonly post?: readonly string[];
  /** The roles that may remove anybody's message in it. Everybody else removes only their own. */
  readonly moderate?: readonly string[];
  /** Whether `@Name` in a message tells that person. On unless false. */
  readonly mentions?: boolean;
  /**
   * TO THE OWNERS (Graview HQ feature:f-talk-to-the-app): each conversation
   * begun here is seen by whoever began it and by the app's editors (the
   * roles a grant of every act names), nobody else. A request or a report
   * is said here.
   */
  readonly to?: "owners";
}

/** A thread on any record (`RoomDeclaration.about`): of every kind that has no thread of its own. */
export const ANY_RECORD = "*";

/**
 * THE THREADS A RECORD OF A KIND HAS, by room id: each room declared about
 * the kind; where there is none, each about any record (`"*"`). One rule,
 * so a declared thread is never doubled by the host's standard one.
 */
export function threadRoomsFor(rooms: AppRooms | undefined, kind: string | undefined): readonly string[] {
  if (!rooms || kind === undefined || kind === MESSAGE_KIND) return [];
  const own = Object.keys(rooms).filter((id) => rooms[id]!.about === kind);
  return own.length > 0 ? own : Object.keys(rooms).filter((id) => rooms[id]!.about === ANY_RECORD);
}

/** Whether a seat holding these roles may read a room, by what the room says (its sight says it again, on the store). */
export const mayReadRoom = (room: RoomDeclaration, roles: readonly string[] | undefined): boolean => room.read === undefined || (roles ?? []).some((role) => room.read!.includes(role));

/** Whether a seat holding these roles may post in a room by its roles alone: its `post`, else its `read`, else anybody. */
export function rolesMayPostIn(room: RoomDeclaration, roles: readonly string[] | undefined): boolean {
  const allowed = room.post ?? room.read;
  return allowed === undefined || (roles ?? []).some((role) => allowed.includes(role));
}

/**
 * THE ROOMS A SEAT MAY USE, by id, in the order the app declares them: each
 * it may read or post in, every one for the host's own seat. What
 * `post-message` offers a seat and names when it is refused a room.
 */
export function roomsOpenTo(rooms: AppRooms | undefined, seat: { readonly roles?: readonly string[] | undefined; readonly system?: boolean | undefined } | undefined): readonly string[] {
  return Object.keys(rooms ?? {}).filter((id) => seat?.system === true || mayReadRoom(rooms![id]!, seat?.roles) || rolesMayPostIn(rooms![id]!, seat?.roles));
}

/** An app's rooms, by address word. */
export type AppRooms = Readonly<Record<string, RoomDeclaration>>;

/** The framework's own kind every room's messages are records of. An app that declares rooms may not declare one of its own by this name (`room-kind-taken`). */
export const MESSAGE_KIND = "message";

/** The acts on a message an app with rooms is given. */
export const POST_MESSAGE = "post-message";
export const EDIT_MESSAGE = "edit-message";
export const REMOVE_MESSAGE = "remove-message";
/**
 * RESOLVE A THREAD, AND REOPEN IT (Graview HQ feature:f-resolve-a-chat-thread):
 * a conversation that is settled folds into one line at the foot of its
 * room, out of the unread count and the bell, and nothing of it is
 * deleted. Kept on the message the thread began with (`resolvedAt`,
 * `resolvedBy`); a new reply reopens it. Its opener's author, or a role the
 * room lets moderate, runs them. Named in the framework's own form, so an
 * app's own act by the plain name stands beside them as the app's.
 */
export const RESOLVE_THREAD = "graview:resolve-thread";
export const REOPEN_THREAD = "graview:reopen-thread";
/**
 * ARCHIVE A THREAD, AND BRING IT BACK (Graview HQ
 * feature:f-person-tends-their-agents-threads): the whole thread set aside,
 * kept whole and undoable, as `archive-<kind>` sets a record aside — out of
 * the room's open threads and its unread counts, folded under "N archived".
 * Kept on the message the thread began with (`archivedAt`, `archivedBy`),
 * run by whoever may resolve it; a new reply brings it back.
 */
export const ARCHIVE_THREAD = "graview:archive-thread";
export const UNARCHIVE_THREAD = "graview:unarchive-thread";
export const THREAD_ACTS = [RESOLVE_THREAD, REOPEN_THREAD, ARCHIVE_THREAD, UNARCHIVE_THREAD] as const;
/** The acts an app with rooms is given: post, edit and remove a message, and resolve and reopen a thread. */
export const ROOM_ACTS = [POST_MESSAGE, EDIT_MESSAGE, REMOVE_MESSAGE, ...THREAD_ACTS] as const;
/** Switch what a message is (its `intent`): its author's, a moderator's or the host's (Graview HQ feature:f-talk-to-the-app). */
export const SET_MESSAGE_INTENT = "set-message-intent";

/**
 * THE FRAMEWORK'S OWN ROOMS (Graview HQ feature:f-conversations-in-the-graph):
 * where every app keeps what its people said to its AI and what the AI said
 * back, whether or not it declares rooms of its own. `~asks` holds the
 * inline AI's questions (the menu's "Ask") and the seat's conversation;
 * `~design` holds the "Better UI" conversations that change how the app
 * looks. An app need not declare them, and may not declare a room of its
 * own whose id starts with `~` (`room-id-reserved`). A conversation in one
 * is seen only by whoever asked it, until they share it.
 */
export const ASKS_ROOM = "~asks";
export const DESIGN_ROOM = "~design";
export const FRAMEWORK_ROOMS = [ASKS_ROOM, DESIGN_ROOM] as const;
export type FrameworkRoom = (typeof FRAMEWORK_ROOMS)[number];

/** Whether a room is one the framework keeps, not one an app declared. */
export const isFrameworkRoom = (room: unknown): room is FrameworkRoom => room === ASKS_ROOM || room === DESIGN_ROOM;

const FRAMEWORK_ROOM_TITLES: Readonly<Record<FrameworkRoom, string>> = { [ASKS_ROOM]: "Questions to the AI", [DESIGN_ROOM]: "Design changes" };

/** A framework room's title, in plain words ("Questions to the AI", "Design changes"); undefined for a room the app declared. */
export const frameworkRoomTitle = (room: string): string | undefined => (isFrameworkRoom(room) ? FRAMEWORK_ROOM_TITLES[room] : undefined);

/** The acts every app is given for its conversations with the AI: keep a finished turn, settle what became of it, share the conversation. */
export const KEEP_AI_TURN = "keep-ai-turn";
export const SETTLE_AI_TURN = "settle-ai-turn";
export const SHARE_CONVERSATION = "share-conversation";
/**
 * THE FRAMEWORK'S OWN FORM OF AN ACT'S NAME (Graview HQ
 * feature:f-framework-act-names-never-break-apps): `graview:` and a
 * kebab-case name. An app's act is named in kebab-case (a document's acts
 * are held to it), which has no `:`, so a name in this form is one no app
 * can already be using, now or when a later version reserves another.
 * Every act the framework reserves from 0.2.27 on is named so. The plain
 * names reserved before (`keep-ai-turn`, `settle-ai-turn`,
 * `share-conversation`, `set-message-intent`) have been refused to every
 * app since they were reserved (`ai-act-taken`), so no app that compiles
 * holds one, and they stay as they are; so do a room's `post-message`,
 * `edit-message` and `remove-message`, refused to an app that declares
 * rooms (`room-act-taken`).
 */
export const FRAMEWORK_ACT_PREFIX = "graview:";

/** Whether an act's name is in the framework's own form, `graview:<name>`. */
export const isFrameworkActName = (name: string | undefined): boolean => name !== undefined && name.startsWith(FRAMEWORK_ACT_PREFIX);

/**
 * THE HOST'S TWO ACTS ON A ROOM TO THE OWNERS (Graview HQ
 * feature:f-talk-request-status-and-moderation): say where a request stands
 * (`status` on the message its thread began with: open, planned, done), and
 * hide a message there (`hidden`) from whoever began the conversation and
 * from the owners alike, so nobody is told of it. The host's own seat or
 * the app's owners run them (`ownerRolesOf`); a visitor or a member who is
 * not an owner is refused, one whose role may change everything included, and neither is offered among an app's acts or an agent's tools.
 * Named in the framework's own form, so an app's own act by the plain name
 * (`set-request-status`, `hide-message`) stands beside them as the app's.
 */
export const SET_REQUEST_STATUS = "graview:set-request-status";
export const HIDE_MESSAGE = "graview:hide-message";
export const AI_ROOM_ACTS = [KEEP_AI_TURN, SETTLE_AI_TURN, SHARE_CONVERSATION, SET_MESSAGE_INTENT, SET_REQUEST_STATUS, HIDE_MESSAGE] as const;

/** Whether an act is one of those: kept by the page's AI desk, the conversation's own controls or the host, never offered among an app's acts or an agent's tools. */
export const isAiRoomAct = (name: string | undefined): boolean => (AI_ROOM_ACTS as readonly (string | undefined)[]).includes(name);

/** Where a request to the owners stands: just asked, planned by the owners, or done. */
export const REQUEST_STATUSES = ["open", "planned", "done"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Each status in plain words, as the Talk panel draws it to whoever asked and to the owners. */
export const REQUEST_STATUS_LABELS: Readonly<Record<RequestStatus, string>> = { open: "Open", planned: "Planned", done: "Done" };

/**
 * A HOST'S OWN ACTION ON A REQUEST TO THE OWNERS (Graview HQ
 * feature:f-talk-host-request-actions): lent by the host (`requestActions`
 * on `mount`, `<Embed>` and the routed face's context) and drawn beside
 * where a request stands, to the app's owners and the host's own seat alone
 * (`answersRequests`) — never to a visitor, a person on a link or a member
 * who is no owner. `run` is handed the request as its readers see it, and
 * what it answers is said in place: `said` once done, `refused` where it
 * was not. A `run` that throws is said as refused. The host knows which
 * app it lent the action to, so the request names none.
 */
export interface RequestAction {
  /** The action's own name, stable across draws: `send-to-staff`, say. */
  readonly id: string;
  /** What its button says: "Send to support", say. */
  readonly label: string;
  readonly run: (request: RequestAsked) => RequestActionResult | Promise<RequestActionResult>;
}

/** A request to the owners, as a request action is handed it: the message its thread began with. */
export interface RequestAsked {
  /** The message the thread began with: the one `graview:set-request-status` keeps the status on. */
  readonly messageId: string;
  /** Its words. */
  readonly said: string;
  /** Who asked, by the name the conversation shows. */
  readonly askerName?: string;
  /** A request or a problem report. */
  readonly intent: "request" | "report";
  /** Where it stands, when the owners have said. */
  readonly status?: RequestStatus;
  /** The room to the owners it was said in, and the record it is on, if any. */
  readonly room: string;
  readonly about?: string;
}

/** What a request action says back: what it did, or why it did not. */
export type RequestActionResult = { readonly said: string } | { readonly refused: string };

/**
 * WHAT A MESSAGE IS (Graview HQ feature:f-talk-to-the-app): a question for
 * the app to answer, something to do, a change to the app, a request to its
 * owners, a report of something wrong, or talk between people. Kept on each
 * message (`intent`); its author, a moderator or the host switches it.
 */
export const INTENTS = ["answer", "act", "change", "request", "report", "discussion"] as const;
export type Intent = (typeof INTENTS)[number];

/** Each intent in plain words, as a person reads it on a message and on its switch. */
export const INTENT_LABELS: Readonly<Record<Intent, string>> = {
  answer: "A question",
  act: "Something to do",
  change: "A change to the app",
  request: "A request to the owners",
  report: "A problem report",
  discussion: "Talk",
};

/** Whether a value is one of the intents. */
export const isIntent = (value: unknown): value is Intent => typeof value === "string" && (INTENTS as readonly string[]).includes(value);

/** Which door a conversation with the AI came through: the inline AI's menu, the seat, or "Better UI". */
export type AiDoor = "menu" | "seat" | "better";

/** Whom a conversation with the AI is shared with, beyond whoever asked it: the roles that may change everything in the app, or everybody. */
export type ConversationShare = "editors" | "everyone";

/**
 * CHAT, ON OR OFF, AS ITS HOST SAYS (Graview HQ feature:f-host-turns-chat-off).
 * A store opened with `chat: false` (`StoreOptions.chat`; `openStore`'s and
 * `openRemote`'s `storeOptions`, `createStoreHandler`'s `chat`, `chat: false`
 * on `mount` and `<Embed>` where they make the store) has none of the three
 * acts of an app's rooms (`post-message`, `edit-message`, `remove-message`),
 * and the face offers and routes no room, no thread, no Conversations and
 * no talk on a record or the bell (`chatOn`). What was said stays in the
 * graph. The conversations the app keeps with its AI are the AI's to keep,
 * kept whenever the host lends the app a model, and not offered as chat
 * while it is off. A support chat is the host's own (`support`), given or
 * not apart from this.
 */
export interface ChatSwitched {
  /** False where the store's host turned chat off. */
  readonly chat?: boolean;
}

/** Whether chat is on for this store: unless its host opened it with `chat: false`. */
export const chatOn = (store: ChatSwitched): boolean => store.chat !== false;

/** The most an app declares, and the longest a message is: a message is talk, not a document. */
export const MOST_ROOMS = 24;
export const LONGEST_MESSAGE = 4000;
export const LONGEST_ROOM_TITLE = 60;
/** The most pictures one message carries (Graview HQ feature:f-chat-pictures): a screenshot or a few photographs, not an album. */
export const MOST_PICTURES = 10;

/** The view name a person's "read up to" markers are kept under (`ViewerState`), one key a room or thread. */
export const ROOMS_READ_STATE = "graview:rooms";

/** A message's fields, as a record of the framework's kind holds them. */
export interface MessageRecord {
  readonly id: string;
  readonly kind: typeof MESSAGE_KIND;
  /** The room's address word. */
  readonly room: string;
  /** The record a thread is on; none in an app-wide room. */
  readonly about?: string;
  /** What was said, in markdown-lite: paragraphs, `*emphasis*`, `**strong**`, `code`, links. Empty once removed. */
  readonly body: string;
  /**
   * THE PICTURES IT CARRIES (Graview HQ feature:f-chat-pictures): each a
   * picture the host's upload answered (`HostFiles.upload`), kept as a
   * record's picture field keeps one. Seen by whoever may read the message,
   * and by nobody else; gone from it once it is removed.
   */
  readonly pictures?: readonly FileValue[];
  /** Who said it: the acting seat's id (a person, or an agent posting as itself). */
  readonly author: string;
  /** The author's name as it was when they posted, for a reader who cannot look them up. */
  readonly authorName?: string;
  /** `human`, `agent`, `system`: who the author was. */
  readonly authorKind?: string;
  /**
   * WHOSE AGENT SAID IT (Graview HQ feature:f-mention-any-marked-kind-and-act-as):
   * on an agent's message, the name of the person it acts for, as they were
   * named when it posted. Every agent's post says whose it is.
   */
  readonly forName?: string;
  /**
   * WHOM AN AGENT SAID IT FOR (Graview HQ
   * feature:f-person-tends-their-agents-threads): the person's seat, as the
   * host said the agent acts for them (`Principal.onBehalfOf`) — the one
   * link a persona's owner and claim read too. That person may resolve,
   * archive and remove what their agent said, never edit it.
   */
  readonly onBehalfOf?: string;
  /** The persona it was said as (`post-message`'s `as`): the record's id, and its name when it was said. Its author is still the seat that said it. */
  readonly persona?: string;
  readonly personaName?: string;
  /** When it was said, an ISO instant. */
  readonly at: string;
  /** The message it answers, in the same room or thread. */
  readonly replyTo?: string;
  /** When it was last changed, if it was. */
  readonly editedAt?: string;
  /** Taken out: the body is gone and the message says so where it stood. */
  readonly removed?: boolean;
  /** In a framework room: whose conversation it is — the person who asked, on the AI's answers too. */
  readonly asker?: string;
  /** In a framework room: the door the conversation came through. */
  readonly door?: AiDoor;
  /** On the AI's answer: the interaction it was (`AiInteraction.id`, `@graview/core/catalog`), whose batches carry lineage `interaction: <id>`. */
  readonly interaction?: string;
  /** On the AI's answer: what became of what it offered (`AiInteraction.outcome`). */
  readonly outcome?: string;
  /** On the AI's answer: the batches it made, in order. */
  readonly batches?: readonly string[];
  /** On the AI's answer: the whole interaction as Activity reads it, as JSON (`interactionsOf`, `@graview/core/catalog`). */
  readonly entry?: string;
  /** Whom the conversation is shared with beyond its asker; unsaid, nobody else. */
  readonly shared?: ConversationShare;
  /** What the message is (`INTENTS`): the app's guess when it was posted, or what its author or the host switched it to. */
  readonly intent?: Intent;
  /** The records it names: each `@` mention of a record and each link to one in its body, read when it was said (and again when it is edited). */
  readonly touches?: readonly string[];
  /** In a room to the owners, on the message a thread began with: where the request stands, as the host or the owners said (`graview:set-request-status`). */
  readonly status?: RequestStatus;
  /** In a room to the owners: held back by the host or the owners (`graview:hide-message`), shown to nobody and told to nobody. */
  readonly hidden?: boolean;
  /** On the message a thread began with: when the thread was resolved (`graview:resolve-thread`); unsaid while it is open. */
  readonly resolvedAt?: string;
  /** Who resolved it: the acting seat as a message's author is said. */
  readonly resolvedBy?: string;
  /** On the message a thread began with: when the whole thread was set aside (`graview:archive-thread`), and by whom; unsaid while it is in the room. */
  readonly archivedAt?: string;
  readonly archivedBy?: string;
}

/** Where a room's messages are, said as one key: the room alone, or the room and the record a thread is on. */
export const roomKey = (room: string, about?: string): string => (about ? `${room}@${about}` : room);
