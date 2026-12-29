import * as z from "../schema/zod.js";
// The type defineMutation reads an input by; the runtime is zod/mini.
import type { ZodType as ClassicType } from "zod";
import type { GraviewApp } from "../app.js";
import { defineMutation } from "../mutations/define-mutation.js";
import { refTo } from "../mutations/node-ref.js";
import type { ActingSeat, AnyMutationDefinition, MutationContext } from "../mutations/types.js";
import { accountAsker, actingSeat, rolesListed, rolesSaid, servedAsker, visitorShaped } from "../permissions/policy.js";
import { membersOnly, OWNER_ROLE } from "../permissions/sight.js";
import type { Grant, Policy, Principal, Sight } from "../permissions/types.js";
import { ActRefusal } from "../refused.js";
import { createSchema, type AnySchema } from "../schema/schema.js";
import { defineNode, labelOf, withArticle } from "../schema/define-node.js";
import type { AnyNodeDefinition } from "../schema/types.js";
import { excerpt } from "../excerpt.js";
import { fileSchema, isFileValue, isImage, type FileValue } from "../schema/files.js";
import { AI_ROOM_ACTS, ANY_RECORD, ASKS_ROOM, chatOn, DESIGN_ROOM, EDIT_MESSAGE, FRAMEWORK_ROOMS, INTENTS, isFrameworkRoom, HIDE_MESSAGE, KEEP_AI_TURN, LONGEST_MESSAGE, MESSAGE_KIND, MOST_PICTURES, POST_MESSAGE, REMOVE_MESSAGE, REOPEN_THREAD, REQUEST_STATUSES, RESOLVE_THREAD, ARCHIVE_THREAD, UNARCHIVE_THREAD, ROOM_ACTS, SET_MESSAGE_INTENT, SET_REQUEST_STATUS, SETTLE_AI_TURN, SHARE_CONVERSATION, roomsOpenTo, threadRoomsFor, type AppRooms, type ChatSwitched, type Intent, type MessageRecord, type RequestStatus, type RoomDeclaration } from "./shape.js";
import { guessIntent, type IntentContext } from "./intent.js";
import { touchesIn } from "./touches.js";
import { seatIdOf } from "./seat.js";
import { PERSONA_ACTS, PERSONAS, personaKindsOf, personaSaidAs } from "./persona-acts.js";

/** Whom an agent's message was said for, and as which persona: kept as it was said. */
const SAID_AS = "Said for whom, and as whom, it was said.";

/** Who a message is by: the acting seat as itself (`seatIdOf`). */
const authorOf = (ctx: MutationContext<AnySchema>): string => seatIdOf(ctx.by, () => ctx.me);
import type { TalkSettings } from "./talk-shape.js";

/*
 * AN APP WITH ROOMS IS GIVEN WHAT THEY NEED, from the declaration alone
 * (Graview HQ feature:f-chat-rooms): the framework's `message` kind, the
 * three acts that make, change and take out a message, a grant that lets
 * whoever a room admits run them, and — where the app says who sees what —
 * a sight for each room's messages. `defineApp` folds them in, and so does
 * a compiled document, so every host that opens the app opens it with
 * them; `toDocument` gives the declaration back without them.
 *
 * EVERY APP KEEPS ITS CONVERSATIONS WITH THE AI THE SAME WAY (Graview HQ
 * feature:f-conversations-in-the-graph): the kind is folded into an app
 * that declares no room too, with the framework's own rooms (`~asks`,
 * `~design`), the three acts that keep a finished turn, settle what became
 * of it and share the conversation, and a sight that shows a conversation
 * to whoever asked it alone until they share it.
 */

/** The framework's own kinds, by definition: they stand on no page, list, district or export of the app's (`isPlaceless`). */
const PLACELESS = new WeakSet<object>();

/** Whether a kind's definition is the framework's own, that stands on no page of the app: a room's messages are read in their room. */
export const isPlaceless = (definition: unknown): boolean => typeof definition === "object" && definition !== null && PLACELESS.has(definition);

/** The app as its author declared it, before its rooms were folded in: what `toDocument` writes. */
const UNFOLDED = new WeakMap<object, GraviewApp<AnySchema>>();

/** The framework's own acts, grant and sights, by object: what an app copied after it was folded is told apart by. */
const FRAMEWORK = new WeakSet<object>();

/** Whether an act, a grant or a sight is one `withRooms` folded in. */
export const isRoomsOwn = (part: unknown): boolean => typeof part === "object" && part !== null && FRAMEWORK.has(part);

/**
 * Whether an act is one of the three the framework's rooms bring, which a
 * store with chat off does not have (Graview HQ
 * feature:f-room-act-is-the-rooms-own). Told by the act, never by its name:
 * an app's own `message` kind keeps its post, edit and remove.
 */
export const isRoomAct = (act: { readonly name: string }): boolean => isRoomsOwn(act) && (ROOM_ACTS as readonly string[]).includes(act.name);

/**
 * THE APP BEFORE `withRooms`: the one it was folded from, or — for a copy
 * of a folded app (`{ ...app, lenses }`) — the copy without the message
 * kind, the three acts, their grant and their sights. Any other app is
 * itself.
 */
export function unfoldedApp<A extends object>(app: A): A {
  const held = UNFOLDED.get(app) as A | undefined;
  if (held) return held;
  const folded = app as unknown as GraviewApp<AnySchema>;
  if (!folded.schema?.definitions?.some(isPlaceless)) return app;
  const schema = createSchema(folded.schema.definitions.filter((definition) => !isPlaceless(definition)) as never, (folded.schema as { readonly computed?: never }).computed);
  const made = folded.policy && folded.policy.grants.every((grant) => FRAMEWORK.has(grant)) && (folded.policy.sees ?? []).every((sight) => FRAMEWORK.has(sight));
  const policy = folded.policy && !made ? { ...folded.policy, grants: folded.policy.grants.filter((grant) => !FRAMEWORK.has(grant)), ...(folded.policy.sees ? { sees: folded.policy.sees.filter((sight) => !FRAMEWORK.has(sight)) } : {}) } : undefined;
  const { policy: _folded, ...rest } = folded;
  const own = { ...rest, schema, mutations: (folded.mutations ?? []).filter((act) => !FRAMEWORK.has(act)), ...(policy ? { policy: policy.sees?.length === 0 ? (({ sees: _, ...kept }) => kept)(policy) : policy } : {}) };
  UNFOLDED.set(app, own as never);
  return own as unknown as A;
}

/** The rooms a thread act (`graview:resolve-thread`, `graview:reopen-thread`) was made for, by the act: which of a seat's rooms hold a thread it could settle. */
const THREAD_ACT_ROOMS = new WeakMap<object, AppRooms>();

/** Whether an app had its rooms folded in. */
export const roomsFolded = (app: object): boolean => UNFOLDED.has(app);

/** The kinds a room's thread is on, each once: every kind of the app (the message kind aside) where a room is a thread on any record. */
const threadKinds = (rooms: AppRooms, schema?: AnySchema): string[] => {
  const named = [...new Set(Object.values(rooms).flatMap((room) => (room.about && room.about !== ANY_RECORD ? [room.about] : [])))];
  if (!Object.values(rooms).some((room) => room.about === ANY_RECORD) || !schema) return named;
  return [...new Set([...named, ...(schema.kinds as readonly string[]).filter((kind) => kind !== MESSAGE_KIND)])];
};

/** The rooms a message kind was made for, by its definition. */
const ROOMS_OF_KIND = new WeakMap<object, AppRooms>();

/** What the host said of talk where it supplied the rooms (`talk`), by the message kind's definition. */
const TALK_OF_KIND = new WeakMap<object, TalkSettings>();

/** What the host said of talk for an app's schema — its visitors' say — where it supplied the rooms (`talk`); undefined where it did not. */
export const talkOfSchema = (schema: AnySchema): TalkSettings | undefined => {
  const definition = schema.tryDefinition(MESSAGE_KIND);
  return definition ? TALK_OF_KIND.get(definition) : undefined;
};

/** Whether a room of the app reads `@Name` as a mention: unless it says `mentions: false`. A room the kind was not made for reads none. */
export function mentionsOnIn(schema: AnySchema, room: unknown): boolean {
  const rooms = ROOMS_OF_KIND.get(schema.tryDefinition(MESSAGE_KIND) ?? {});
  const declared = typeof room === "string" ? rooms?.[room] : undefined;
  return declared !== undefined && declared.mentions !== false;
}

/** The rooms an app's schema was given its message kind for: what a page reads them from when it holds only the store. */
export const roomsOfSchema = (schema: AnySchema): AppRooms | undefined => {
  const definition = schema.tryDefinition(MESSAGE_KIND);
  return definition ? ROOMS_OF_KIND.get(definition) : undefined;
};

/** The rooms of an app's schema a principal may use, by id (`roomsOpenTo`), as `post-message` reads its acting seat: what its tool offers that seat. */
export const roomsOpenToPrincipal = (schema: AnySchema, principal: Principal): readonly string[] => roomsOpenTo(roomsOfSchema(schema), actingSeat(principal));

/**
 * An act's tool input as a seat is offered it: a room act's `room` lists
 * the rooms that seat may use (`roomsOpenToPrincipal`), and a seat with none
 * is offered no room act (undefined) — not post, and not edit or remove,
 * which name no room. Every other act's input is as it was. What every
 * surface that knows its seat hands an agent.
 */
export function roomsOfferedIn<T extends Readonly<Record<string, unknown>>>(act: { readonly name: string }, input: T, rooms: readonly string[]): T | undefined {
  // Resolve and Reopen: offered to a seat that may use a room where a thread is resolved — any but one to the owners, whose requests keep their status.
  const declared = THREAD_ACT_ROOMS.get(act);
  if (declared) return rooms.some((id) => declared[id] !== undefined && declared[id]!.to !== "owners") ? input : undefined;
  const properties = input["properties"] as Readonly<Record<string, Readonly<Record<string, unknown>>>> | undefined;
  if (!isRoomAct(act)) return input;
  if (rooms.length === 0) return undefined;
  if (!properties?.["room"]) return input;
  return { ...input, properties: { ...properties, room: { ...properties["room"], enum: [...rooms] } } };
}

/** The app's rooms, unless its host turned chat off for this store (`chatOn`): what a page draws a room, a thread or the bell for. */
export const roomsOn = (store: ChatSwitched & { readonly schema: AnySchema }): AppRooms | undefined => (chatOn(store) ? roomsOfSchema(store.schema) : undefined);

/** Whether a page offers this store's conversations at all — the rooms' and those kept with the AI, in Conversations, on a record and on the bell: the app keeps talk, and chat is on. */
export const talkOn = (store: ChatSwitched & { readonly schema: AnySchema }): boolean => chatOn(store) && store.schema.tryDefinition(MESSAGE_KIND) !== undefined;

/** The framework's message kind, for these rooms. */
export function messageKind(rooms: AppRooms, talk?: TalkSettings): AnyNodeDefinition {
  const ids = [...Object.keys(rooms), ...FRAMEWORK_ROOMS] as unknown as [string, ...string[]];
  const definition = defineNode(MESSAGE_KIND, {
    description: "Something somebody said in one of the app's rooms or in the thread on one of its records, or to the app's AI and what it said back.",
    // In zod/mini, as a compiled document's kinds are: a page that draws a room carries no classic zod.
    fields: z.object({
      room: ids.length > 0 ? z.enum(ids) : z.string(),
      about: z.optional(z.string()),
      body: z.string().check(z.maxLength(LONGEST_MESSAGE)),
      // The pictures it carries (Graview HQ feature:f-chat-pictures): a record's picture field, so every face, export and reader that knows a file knows these.
      pictures: z.optional(z.array(fileSchema("image")).check(z.maxLength(MOST_PICTURES))),
      author: z.string().check(z.minLength(1)),
      authorName: z.optional(z.string()),
      authorKind: z.optional(z.string()),
      // Whose agent said it, and the persona it was said as (Graview HQ feature:f-mention-any-marked-kind-and-act-as).
      forName: z.optional(z.string()),
      onBehalfOf: z.optional(z.string()),
      persona: z.optional(z.string()),
      personaName: z.optional(z.string()),
      at: z.string().check(z.minLength(1)),
      replyTo: z.optional(z.string()),
      editedAt: z.optional(z.string()),
      removed: z.optional(z.boolean()),
      asker: z.optional(z.string()),
      door: z.optional(z.enum(["menu", "seat", "better"])),
      interaction: z.optional(z.string()),
      outcome: z.optional(z.string()),
      batches: z.optional(z.array(z.string())),
      entry: z.optional(z.string()),
      shared: z.optional(z.enum(["editors", "everyone"])),
      intent: z.optional(z.enum(INTENTS as unknown as [Intent, ...Intent[]])),
      touches: z.optional(z.array(z.string())),
      status: z.optional(z.enum(REQUEST_STATUSES as unknown as [RequestStatus, ...RequestStatus[]])),
      hidden: z.optional(z.boolean()),
      // On the message a thread began with: resolved, when and by whom (Graview HQ feature:f-resolve-a-chat-thread).
      resolvedAt: z.optional(z.string()),
      resolvedBy: z.optional(z.string()),
      // The whole thread set aside, when and by whom (Graview HQ feature:f-person-tends-their-agents-threads).
      archivedAt: z.optional(z.string()),
      archivedBy: z.optional(z.string()),
    }) as never,
    plural: "Messages",
    display: { glance: ["body", "authorName", "at"] },
    label: (node: MessageRecord) => (node.removed ? "A removed message" : excerpt(node.body, 60) || (node.pictures?.length ? (node.pictures.length === 1 ? "A picture" : `${node.pictures.length} pictures`) : "A message")),
    // A message is talk: kept, changed by its author, taken out by its tombstone — never archived, merged or tidied.
    archives: false,
    tidying: "never",
    fixed: { room: "A message stays in the room it was said in.", about: "A message stays on the record it was said about.", author: "A message is its author's.", authorName: "Said as they were named when they posted.", authorKind: "Said as who they were when they posted.", forName: SAID_AS, onBehalfOf: SAID_AS, persona: SAID_AS, personaName: SAID_AS, at: "When it was said.", replyTo: "What it answers stays what it answered.", asker: "A conversation with the AI stays its asker's.", door: "Where the conversation was had.", interaction: "What the AI was asked, once." },
  });
  PLACELESS.add(definition);
  // The rooms the app declared, never the framework's: a page draws a room, a thread or a bell only for those.
  if (Object.keys(rooms).length > 0) ROOMS_OF_KIND.set(definition, rooms);
  if (talk) TALK_OF_KIND.set(definition, talk);
  return definition as unknown as AnyNodeDefinition;
}

/** Whether a seat holding these roles is one a list of roles admits: unsaid, everybody. The host's own seat, acting for nobody, is always admitted. */
const admits = (allowed: readonly string[] | undefined, by: ActingSeat | undefined): boolean =>
  allowed === undefined || by?.system === true || rolesListed(by?.roles).some((role) => allowed.includes(role));

/** Eight letters nobody guesses: what a message's id is made unguessable by. */
function unguessable(): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return random.replace(/-/g, "").slice(0, 10);
}

/** The room a message names, among those this seat may use (`roomsOpenTo`), or a refusal that says which those are: one it may not use is refused as one there is not. */
function roomNamed(rooms: AppRooms, id: string, by: ActingSeat | undefined): RoomDeclaration {
  const open = roomsOpenTo(rooms, by);
  if (!open.includes(id)) throw new ActRefusal(`There is no room "${id}" here. The rooms you may use are: ${open.join(", ") || "none"}.`, "missing");
  return rooms[id]!;
}

/** A seat no room of the app admits (`roomsOpenTo`) changes nothing said in one, its own earlier messages included: every list of acts offers it none. */
function noRoomRefuses(rooms: AppRooms, by: ActingSeat | undefined, doing: "edit" | "remove"): void {
  if (roomsOpenTo(rooms, by).length === 0) throw new ActRefusal(`None of the app's rooms is open to you, so you may not ${doing} a message.`, "forbidden");
}

/** The message an act names, as the seat sees it. */
function messageNamed(ctx: MutationContext<AnySchema>, id: string): MessageRecord {
  const node = ctx.graph.getNode(id) as unknown as MessageRecord | undefined;
  if (!node || node.kind !== MESSAGE_KIND) throw new ActRefusal(`There is no message "${id}" here.`, "missing");
  return node;
}

/**
 * Whether a message is the acting seat's own: its author is the seat, or the
 * person the seat acts as. A visitor's is one they said, kept under them
 * (`visitorAsker`).
 */
function ownMessage(ctx: MutationContext<AnySchema>, message: MessageRecord): boolean {
  // Said by this seat, and kept under this one visitor: an owner's answer in their conversation is kept under them too, and is not theirs.
  if (isVisitorSeat(ctx.by)) return ctx.by?.visitorAsker !== undefined && servedAsker(message.asker) === ctx.by.visitorAsker && message.author === authorOf(ctx);
  return (ctx.by?.id !== undefined && message.author === ctx.by.id) || (ctx.by?.kind !== "agent" && ctx.me !== undefined && message.author === ctx.me) || (ctx.by?.kind === "agent" && message.author === authorOf(ctx));
}

/**
 * WHETHER THE ACTING SEAT TENDS A MESSAGE (Graview HQ
 * feature:f-person-tends-their-agents-threads): its own, or — for a person
 * who joined the app — one their own agent said for them (`onBehalfOf`).
 * What lets them resolve, archive and remove it; never edit it. A visitor,
 * a person on a link, and anybody else's agent tend nothing more.
 */
function tends(ctx: MutationContext<AnySchema>, message: MessageRecord): boolean {
  if (ownMessage(ctx, message)) return true;
  const by = ctx.by;
  if (!by || by.kind === "agent" || talksAsVisitorSeat(by)) return false;
  return message.authorKind === "agent" && message.onBehalfOf !== undefined && message.onBehalfOf === by.id;
}

/** A body as it is kept: trimmed at its ends, never longer than a message is, and never empty unless the message carries a picture. */
function bodyOf(body: string, pictured = false): string {
  const said = body.replace(/\r\n?/g, "\n").trim();
  if (said === "" && !pictured) throw new ActRefusal("Write something to say first.", "invalid");
  if (said.length > LONGEST_MESSAGE) throw new ActRefusal(`A message holds ${LONGEST_MESSAGE} characters; this one has ${said.length}.`, "invalid");
  return said;
}

/**
 * THE PICTURES A MESSAGE IS GIVEN (Graview HQ feature:f-chat-pictures), as
 * it keeps them: each a picture the host's upload answered, each once, no
 * more than a message carries. A visitor attaches one only where the owner
 * allowed it (`talk.visitorPictures`).
 */
function picturesGiven(ctx: MutationContext<AnySchema>, given: readonly unknown[] | undefined, talk: TalkSettings | undefined): FileValue[] {
  if (given === undefined || given.length === 0) return [];
  if (talksAsVisitorSeat(ctx.by) && talk?.visitorPictures !== true) throw new ActRefusal("Visitors may not add pictures here.", "forbidden");
  const kept: FileValue[] = [];
  for (const one of given) {
    if (!isFileValue(one) || !isImage(one)) throw new ActRefusal("A message carries pictures the host stored, at a path on this host.", "invalid");
    // The host decides which stored pictures this seat may attach (`StoreOptions.mayAttach`); without its say, only one this page uploaded. Anything else is refused.
    if (ctx.mayAttach?.(one.href) !== true) throw new ActRefusal(`“${one.name}” can't be added here: add the picture again from this page.`, "forbidden");
    if (!kept.some((held) => held.href === one.href)) kept.push(one);
  }
  if (kept.length > MOST_PICTURES) throw new ActRefusal(`A message carries up to ${MOST_PICTURES} pictures; this one has ${kept.length}.`, "invalid");
  return kept;
}

/** What a message says in a line, where its words are none: what it carries. */
const saidOf = (body: string | undefined, pictures: number): string => excerpt(body ?? "", 60) || (pictures === 1 ? "a picture" : pictures > 1 ? `${pictures} pictures` : "");

/** Whether a seat is a visitor: somebody who never joined the app, or an agent acting for one. */
const isVisitorSeat = (by: ActingSeat | undefined): boolean => by?.visitor === true || by?.kind === "visitor";

/** Whether Talk takes a seat as a visitor: one (`isVisitorSeat`), or a person on a link who is not a member (`linkVisitor`), whatever roles it holds. Never the owners' side. */
const talksAsVisitorSeat = (by: ActingSeat | undefined): boolean => isVisitorSeat(by) || by?.linkVisitor === true;

/** Whether a seat moderates a room by its roles: in a room to the owners, only the host's seat or somebody who joined the app (`talksAsVisitorSeat`). */
const moderates = (room: RoomDeclaration | undefined, by: ActingSeat | undefined): boolean =>
  room?.moderate !== undefined && admits(room.moderate, by) && (room.to !== "owners" || by?.system === true || !talksAsVisitorSeat(by));

/** What a request to the owners from a seat every signed-out visitor shares, naming no one visitor (`Principal.visitorKey`), is answered with. */
export const SIGN_IN_TO_ASK = "Sign in to send the owners a request.";

/** What a message said to the owners is: a request or a report, never talk. */
const toOwnersIntent = (intent: Intent): Intent => (intent === "report" ? "report" : "request");

/** Extra the acts of an app's rooms are made with: what the host said of talk, and the acts a message may name (for the guess at what it is). */
export interface RoomActsOptions {
  readonly talk?: TalkSettings;
  readonly acts?: () => IntentContext["acts"];
  /** The roles that may change everything in the app (`editorRolesOf`): who answers a conversation with the owners. */
  readonly editors?: readonly string[] | "*";
}

/** The three acts of an app's rooms: post, edit your own, remove your own (or anybody's, for a role a room lets moderate). */
export function roomActs(rooms: AppRooms, schema?: AnySchema, options: RoomActsOptions = {}): AnyMutationDefinition<AnySchema>[] {
  const threads = threadKinds(rooms, schema);
  const personas = schema ? personaKindsOf(schema) : [];
  const talk = options.talk;
  /** Whether the acting seat is on a conversation with the owners: whoever began it, the app's owners, or the host's own seat. */
  const ownersSide = (ctx: MutationContext<AnySchema>, _rooms: AppRooms, asker: string | undefined): boolean =>
    ctx.by?.system === true || (asker !== undefined && (askerOf(ctx) === asker || (!isVisitorSeat(ctx.by) && authorOf(ctx) === asker))) || (!talksAsVisitorSeat(ctx.by) && (options.editors === "*" || (options.editors ?? []).some((role) => rolesListed(ctx.by?.roles).includes(role))));
  const post = defineMutation(POST_MESSAGE, {
    title: "Post a message",
    description: "Say something in one of the app's rooms, or in the thread on a record. It may carry pictures the host's upload answered (pictures), with or without words.",
    creates: [MESSAGE_KIND],
    // Any word: which rooms a seat may use is the seat's, so its tool offers those (`roomsOpenTo`) and the act refuses the rest.
    input: z.object({
      room: z.string().check(z.minLength(1)),
      ...(threads.length > 0 ? { about: z.optional(refTo(threads)) } : {}),
      body: z.optional(z.string().check(z.maxLength(LONGEST_MESSAGE))),
      pictures: z.optional(z.array(fileSchema("image")).check(z.maxLength(MOST_PICTURES))),
      replyTo: z.optional(refTo([MESSAGE_KIND])),
      intent: z.optional(z.enum(INTENTS as unknown as [Intent, ...Intent[]])),
      // A persona the seat acts as now (`graview:act-as`): the message is said as it, and still says whose agent said it.
      ...(personas.length > 0 ? { as: z.optional(refTo(personas)) } : {}),
    }) as unknown as ClassicType<{ room: string; about?: string; body?: string; pictures?: FileValue[]; replyTo?: string; intent?: Intent; as?: string }>,
    describe: (args, graph) => {
      const room = rooms[args.room];
      const about = "about" in args && typeof args.about === "string" ? graph.getNode(args.about) : undefined;
      // The record's name as its kind says it, never its id.
      const named = about ? labelOf(schema?.tryDefinition(String((about as { kind: unknown }).kind)) as never, about as never) : undefined;
      return `Post in ${room?.title ?? args.room}${named && named !== (about as { id?: string }).id ? ` about ${named}` : ""}: ${saidOf(args.body, args.pictures?.length ?? 0)}`;
    },
    apply(ctx, args) {
      const room = roomNamed(rooms, args.room, ctx.by);
      const about = "about" in args && typeof args.about === "string" && args.about !== "" ? args.about : undefined;
      const anyRecord = room.about === ANY_RECORD;
      if (room.about && about === undefined) throw new ActRefusal(anyRecord ? `${room.title} is a thread on a record: say which one this is about.` : `${room.title} is a thread on each ${room.about}: say which one this is about.`, "invalid");
      if (!room.about && about !== undefined) throw new ActRefusal(`${room.title} is one room for the whole app, about no one record.`, "invalid");
      if (about !== undefined) {
        const record = ctx.graph.getNode(about);
        if (!record || (anyRecord ? !threadRoomsFor(rooms, record.kind).includes(args.room) : record.kind !== room.about)) {
          throw new ActRefusal(anyRecord ? (record ? `A ${record.kind} has its own thread; say it there.` : `There is no record "${about}" here to talk about.`) : `There is no ${room.about} "${about}" here to talk about.`, "missing");
        }
      }
      const allowed = room.post ?? room.read;
      if (!admits(allowed, ctx.by)) throw new ActRefusal(`Only ${rolesSaid(allowed!)} may post in ${room.title}.`, "forbidden");
      const answered = args.replyTo !== undefined ? messageNamed(ctx as never, args.replyTo) : undefined;
      if (answered && (answered.room !== args.room || (answered.about ?? undefined) !== about)) throw new ActRefusal("A reply answers a message in the same room, or the same thread.", "invalid");
      // Visitors, where the host supplied the rooms (`talk.visitors`): kept out unless it lets them send the owners a request or a report. A person on a link who is not a member is one here (`linkVisitor`).
      if (talk && talksAsVisitorSeat(ctx.by)) {
        if (talk.visitors !== "limited") throw new ActRefusal("Visitors may not post here.", "forbidden");
        if (room.to !== "owners") throw new ActRefusal("A visitor may only send the app's owners a request or a report.", "forbidden");
      }
      const pictures = picturesGiven(ctx as never, args.pictures, talk);
      const body = bodyOf(args.body ?? "", pictures.length > 0);
      const guessed = args.intent ?? guessIntent(body, { acts: options.acts?.() ?? [] });
      const intent = room.to === "owners" ? toOwnersIntent(guessed) : guessed;
      // A visitor's request is kept under that one visitor (`visitorAsker`); a seat every signed-out visitor shares, naming none, keeps none.
      if (room.to === "owners" && isVisitorSeat(ctx.by) && askerOf(ctx as never) === undefined) throw new ActRefusal(SIGN_IN_TO_ASK, "forbidden");
      // Said to the owners: the conversation is its first author's, and seen by them and the owners (`to: "owners"`).
      // Anywhere else, a visitor's message is kept under them too, so it is theirs alone to change.
      // An answer is kept under whom the conversation is, as it is served (`servedAsker`); a name only a visitor's may be (`visitorShaped`) is kept only for a visitor.
      const begun = askerOf(ctx as never) ?? authorOf(ctx as never);
      const asker = room.to === "owners" ? (answered ? servedAsker(answered.asker ?? accountAsker(answered.author)) : isVisitorSeat(ctx.by) || !visitorShaped(begun) ? begun : undefined) : isVisitorSeat(ctx.by) ? ctx.by?.visitorAsker : undefined;
      if (room.to === "owners" && answered && !ownersSide(ctx as never, rooms, asker)) throw new ActRefusal("Only whoever began it, or the app's owners, may answer a conversation with the owners.", "forbidden");
      const by = ctx.by;
      const author = authorOf(ctx as never);
      const said = "as" in args && typeof args.as === "string" && args.as !== "" ? personaSaidAs(ctx as never, args.as) : undefined;
      const touches = touchesIn(body, ctx.graph as never, (schema ?? ctx.schema) as AnySchema, about);
      ctx.addNode({
        // Unguessable, so an id asked for or stepped past says nothing of a room the seat may not read.
        id: ctx.freshId(`${args.room}-${unguessable()}`, MESSAGE_KIND),
        kind: MESSAGE_KIND,
        room: args.room,
        ...(about !== undefined ? { about } : {}),
        body,
        ...(pictures.length > 0 ? { pictures } : {}),
        author,
        ...(by?.name ? { authorName: by.name } : {}),
        ...(by?.kind ? { authorKind: by.kind } : {}),
        ...(by?.kind === "agent" && by.person?.id !== undefined ? { onBehalfOf: by.person.id } : {}),
        ...(by?.kind === "agent" && by.person?.name ? { forName: by.person.name } : {}),
        ...(said ? { persona: said.id, personaName: said.name } : {}),
        at: ctx.now ?? new Date().toISOString(),
        ...(args.replyTo !== undefined ? { replyTo: args.replyTo } : {}),
        ...(asker !== undefined ? { asker } : {}),
        intent,
        ...(touches.length > 0 ? { touches } : {}),
      } as never);
      // A reply to a resolved thread reopens it, in the same change, so nothing said is folded away unseen.
      const opener = answered ? threadOpener(ctx as never, answered) : undefined;
      if (opener?.resolvedAt !== undefined || opener?.archivedAt !== undefined) ctx.patchNode(opener.id, { resolvedAt: undefined, resolvedBy: undefined, archivedAt: undefined, archivedBy: undefined });
    },
  });
  const edit = defineMutation(EDIT_MESSAGE, {
    title: "Edit the message",
    description: "Change what you said, or take pictures off it (pictures: the ones it keeps). Only its author may.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["body", "pictures", "editedAt", "touches"],
    idempotent: true,
    input: z.object({ id: refTo([MESSAGE_KIND]), body: z.optional(z.string().check(z.maxLength(LONGEST_MESSAGE))), pictures: z.optional(z.array(fileSchema("image")).check(z.maxLength(MOST_PICTURES))) }) as unknown as ClassicType<{ id: string; body?: string; pictures?: FileValue[] }>,
    describe: (args) => (args.body === undefined ? "Take pictures off a message" : `Edit a message: ${excerpt(args.body, 60)}`),
    apply(ctx, args) {
      noRoomRefuses(rooms, ctx.by, "edit");
      const message = messageNamed(ctx as never, args.id);
      if (message.removed) throw new ActRefusal("That message was removed; there is nothing to edit.", "invalid");
      if (!ownMessage(ctx as never, message)) throw new ActRefusal("Only whoever said it may edit a message.", "forbidden");
      // An edit keeps pictures the message already carries, or takes them off; a picture is added only with what is posted.
      const had = message.pictures ?? [];
      const kept = args.pictures === undefined ? had : had.filter((one) => args.pictures!.some((asked) => isFileValue(asked) && asked.href === one.href));
      if (args.pictures !== undefined && args.pictures.some((asked) => !had.some((one) => isFileValue(asked) && one.href === asked.href))) throw new ActRefusal("An edit keeps or takes off the pictures a message carries; post a new message to add one.", "invalid");
      const body = bodyOf(args.body ?? message.body, kept.length > 0);
      if (body === message.body && kept.length === had.length) return;
      const touches = touchesIn(body, ctx.graph as never, (schema ?? ctx.schema) as AnySchema, message.about);
      ctx.patchNode(args.id, { body, ...(kept.length !== had.length ? { pictures: kept.length > 0 ? kept : undefined } : {}), editedAt: ctx.now ?? new Date().toISOString(), touches: touches.length > 0 ? touches : undefined });
    },
  });
  const remove = defineMutation(REMOVE_MESSAGE, {
    title: "Remove the message",
    description: "Take a message out, its pictures with it. It says it was removed where it stood; undo puts it back.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["body", "pictures", "removed"],
    destructive: true,
    idempotent: true,
    input: z.object({ id: refTo([MESSAGE_KIND]) }) as unknown as ClassicType<{ id: string }>,
    describe: () => "Remove a message",
    apply(ctx, args) {
      noRoomRefuses(rooms, ctx.by, "remove");
      const message = messageNamed(ctx as never, args.id);
      if (message.removed) return;
      const room = rooms[message.room];
      if (!tends(ctx as never, message) && !moderates(room, ctx.by)) {
        throw new ActRefusal(room?.moderate ? `Only whoever said it, or ${rolesSaid(room.moderate)}, may remove a message.` : "Only whoever said it may remove a message.", "forbidden");
      }
      // Its pictures go with it, off what anybody is served. Undo puts them back, so the bytes are the host's to keep while anything can still hold them: another record, or a change that can be undone.
      ctx.patchNode(args.id, { body: "", removed: true, ...(message.pictures !== undefined ? { pictures: undefined } : {}) });
    },
  });
  /**
   * The thread a message is part of, by the message it began with, as the
   * acting seat may resolve or reopen it: its opener's author, or a role the
   * room lets moderate (`moderates`, the rule `remove-message` takes anybody's
   * message out by), or the host's own seat. A thread in a room to the owners
   * is a request or a report, whose status is its state.
   */
  /**
   * RESOLVE AND REOPEN (Graview HQ feature:f-resolve-a-chat-thread), one
   * act each, kept on the message the thread began with, as the acting seat
   * may: its author, a role the room lets moderate (`moderates`, the rule
   * `remove-message` takes anybody's message out by), or the host's own seat.
   * A thread in a room to the owners is a request or a report, whose status
   * is its state.
   */
  // Resolve folds a settled thread into one line; archive sets the whole thread aside, out of open threads and unread counts, undoably.
  const settling = (name: string, resolves: boolean, field: "resolved" | "archived" = "resolved") => {
    const [on, off] = field === "archived" ? ["Archive", "Bring back"] : ["Resolve", "Reopen"];
    const verb = resolves ? on : off;
    return defineMutation(name, {
      title: `${verb} the thread`,
      description: field === "archived" ? `${verb} a whole thread, out of open threads and unread counts until brought back.` : resolves ? "Fold a settled thread into one line at the foot of its room." : "Bring a resolved thread back.",
      subject: { kinds: [MESSAGE_KIND], arg: "id" },
      writes: field === "archived" ? ["archivedAt", "archivedBy"] : ["resolvedAt", "resolvedBy"],
      idempotent: true,
      input: z.object({ id: refTo([MESSAGE_KIND]) }) as unknown as ClassicType<{ id: string }>,
      describe: () => `${verb} a thread`,
      apply(ctx, args) {
        const opener = threadOpener(ctx as never, messageNamed(ctx as never, args.id));
        const room = rooms[opener.room];
        if (!room || room.to === "owners") throw new ActRefusal("A request says where it stands instead.", "invalid");
        // Its author, the person whose agent began it, a role the room lets moderate, or the host.
        if (!tends(ctx as never, opener) && ctx.by?.system !== true && !moderates(room, ctx.by)) throw new ActRefusal(`Only whoever began the thread${room.moderate ? `, or ${rolesSaid(room.moderate)},` : ""} may ${on.toLowerCase()} or ${off.toLowerCase()} it.`, "forbidden");
        const at = field === "archived" ? "archivedAt" : "resolvedAt";
        const who = field === "archived" ? "archivedBy" : "resolvedBy";
        if ((opener[at] !== undefined) !== resolves) ctx.patchNode(opener.id, resolves ? { [at]: ctx.now ?? new Date().toISOString(), [who]: authorOf(ctx as never) } : { [at]: undefined, [who]: undefined });
      },
    });
  };
  const resolve = settling(RESOLVE_THREAD, true);
  const reopen = settling(REOPEN_THREAD, false);
  const archive = settling(ARCHIVE_THREAD, true, "archived");
  const unarchive = settling(UNARCHIVE_THREAD, false, "archived");
  const all = [post, edit, remove, resolve, reopen, archive, unarchive];
  for (const act of all) FRAMEWORK.add(act);
  for (const act of [resolve, reopen, archive, unarchive]) THREAD_ACT_ROOMS.set(act, rooms);
  return all as unknown as AnyMutationDefinition<AnySchema>[];
}

/** The instant one thousandth of a second after another, so an answer is read after what it answers. */
const justAfter = (at: string): string => {
  const time = Date.parse(at);
  return Number.isNaN(time) ? at : new Date(time + 1).toISOString();
};

/** Who a conversation is kept for: the account acting, or the person an agent acts for; a visitor by the one visitor they are (`visitorAsker`), else nobody. */
const askerOf = (ctx: MutationContext<AnySchema>): string | undefined => {
  if (ctx.by?.system) return undefined;
  if (isVisitorSeat(ctx.by)) return ctx.by?.visitorAsker;
  // A name of the shape a visitor's is kept in is only ever a visitor's (`accountAsker`).
  return accountAsker(ctx.by?.person ? ctx.by.person.id : ctx.by?.id);
};

/** Whether the acting seat is the asker of a conversation: its own account or the person it is bound to, or the host's own seat. */
const asksIt = (ctx: MutationContext<AnySchema>, message: MessageRecord): boolean =>
  ctx.by?.system === true || (message.asker !== undefined && servedAsker(message.asker) === askerOf(ctx));

/** Whether the AI is what keeps a turn: an agent acting for a person, or the host's own seat. A person does not write what the AI said. */
const theAi = (ctx: MutationContext<AnySchema>): boolean => ctx.by?.system === true || (ctx.by?.kind === "agent" && ctx.by.person?.id !== undefined);

/** The AI's answers already kept in the framework's rooms, as the acting seat sees them. */
const aiAnswers = (ctx: MutationContext<AnySchema>): MessageRecord[] =>
  (ctx.graph.nodesOfKind(MESSAGE_KIND) as unknown as MessageRecord[]).filter((message) => isFrameworkRoom(message.room) && message.authorKind === "agent" && message.interaction !== undefined);

/** Whether an interaction's kept entry, where it names who asked, names the conversation's asker. The host's own seat keeps any. */
function entryIsFor(ctx: MutationContext<AnySchema>, entry: string | undefined, asker: string | undefined): boolean {
  if (entry === undefined || ctx.by?.system === true) return true;
  let by: unknown;
  try {
    by = (JSON.parse(entry) as { by?: unknown }).by;
  } catch {
    return true;
  }
  const id = by && typeof by === "object" ? (by as { id?: unknown }).id : undefined;
  // A visitor's entry names the seat the host served them as; what it is kept under is the visitor (`visitorAsker`).
  const seat = isVisitorSeat(ctx.by) ? (ctx.by?.person?.id ?? ctx.by?.id) : undefined;
  return id === undefined || id === asker || (seat !== undefined && id === seat);
}

/** The opening message of a conversation with the AI: the one it replies to, or itself. */
function openerOf(ctx: MutationContext<AnySchema>, id: string): MessageRecord {
  const message = messageNamed(ctx, id);
  if (!isFrameworkRoom(message.room)) throw new ActRefusal("That message is not part of a conversation with the AI.", "invalid");
  return message.replyTo ? messageNamed(ctx, message.replyTo) : message;
}

/** Every message of a conversation with the AI, its opener first. */
function threadMessages(ctx: MutationContext<AnySchema>, opener: MessageRecord): MessageRecord[] {
  return [opener, ...(ctx.graph.nodesOfKind(MESSAGE_KIND) as unknown as MessageRecord[]).filter((message) => message.replyTo === opener.id)];
}

/** A body as an AI turn keeps it: what was said, cut to what a message holds. */
const turnBody = (said: string, fallback: string): string => {
  const kept = said.replace(/\r\n?/g, "\n").trim() || fallback;
  return kept.length > LONGEST_MESSAGE ? `${kept.slice(0, LONGEST_MESSAGE - 1)}…` : kept;
};

const OUTCOMES = ["offered", "accepted", "partly", "dismissed", "drawn", "failed", "said"] as const;

/**
 * THE THREE ACTS OF A CONVERSATION WITH THE AI (Graview HQ
 * feature:f-conversations-in-the-graph): keep a finished turn — what the
 * person asked, as a message by them, and what the AI said, as a message by
 * it — as the opening of a conversation or a reply in one; settle what
 * became of what it offered; and share the conversation with the app's
 * editors or everybody, or keep it to its asker again. Streamed words are
 * never kept: only a turn once it is over.
 */
export function aiRoomActs(schema?: AnySchema, rooms: AppRooms = {}, acts?: () => IntentContext["acts"], editors: readonly string[] | "*" = "*", owners: readonly string[] | "*" = editors): AnyMutationDefinition<AnySchema>[] {
  const keep = defineMutation(KEEP_AI_TURN, {
    title: "Keep a conversation with the AI",
    description: "Keep what somebody asked the app's AI and what it said back, as two messages of a conversation only they see until they share it.",
    creates: [MESSAGE_KIND],
    input: z.object({
      room: z.enum([ASKS_ROOM, DESIGN_ROOM]),
      about: z.optional(z.string()),
      ask: z.string().check(z.minLength(1)),
      askPictures: z.optional(z.array(fileSchema("image")).check(z.maxLength(MOST_PICTURES))),
      answer: z.string(),
      follows: z.optional(refTo([MESSAGE_KIND])),
      door: z.optional(z.enum(["menu", "seat", "better"])),
      agent: z.optional(z.string().check(z.maxLength(80))),
      interaction: z.optional(z.string()),
      outcome: z.optional(z.enum(OUTCOMES)),
      batches: z.optional(z.array(z.string())),
      entry: z.optional(z.string()),
      intent: z.optional(z.enum(INTENTS as unknown as [Intent, ...Intent[]])),
    }) as unknown as ClassicType<{ room: string; about?: string; ask: string; askPictures?: FileValue[]; answer: string; follows?: string; door?: "menu" | "seat" | "better"; agent?: string; interaction?: string; outcome?: string; batches?: string[]; entry?: string; intent?: Intent }>,
    describe: (args) => `Keep a conversation with the AI: ${excerpt(args.ask, 60)}`,
    apply(ctx, args) {
      if (!theAi(ctx as never)) throw new ActRefusal("A conversation with the AI is kept by the app's AI, acting for the person who asked.", "forbidden");
      const asker = askerOf(ctx as never);
      if (asker === undefined && !ctx.by?.system) throw new ActRefusal("A conversation with the AI is kept for somebody: sign in to keep one.", "forbidden");
      if (args.interaction !== undefined && aiAnswers(ctx as never).some((message) => message.interaction === args.interaction)) throw new ActRefusal("That turn with the AI is already kept; what became of it is settled instead.", "invalid");
      if (!entryIsFor(ctx as never, args.entry, asker)) throw new ActRefusal("A turn with the AI is kept only for whoever asked it.", "forbidden");
      const opener = args.follows !== undefined ? openerOf(ctx as never, args.follows) : undefined;
      if (opener && (opener.room !== args.room || !asksIt(ctx as never, opener))) throw new ActRefusal("A conversation with the AI goes on only in its own room, and only for whoever asked it.", "forbidden");
      const now = ctx.now ?? new Date().toISOString();
      const about = opener ? opener.about : args.about !== undefined && args.about !== "" ? args.about : undefined;
      const by = ctx.by;
      const person = by?.person ?? (by?.kind === "agent" ? undefined : by);
      // Named for the interaction where there is one (its id is unguessable), so the entry and its messages are found by each other; else unguessable.
      const token = args.interaction ? args.interaction.toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 48) : unguessable();
      const askId = ctx.freshId(`ask-${token}`, MESSAGE_KIND);
      const common = {
        kind: MESSAGE_KIND,
        room: args.room,
        ...(about !== undefined ? { about } : {}),
        ...(asker !== undefined ? { asker } : {}),
        ...(args.door ? { door: args.door } : {}),
        ...(opener?.shared ? { shared: opener.shared } : {}),
      };
      // What the person asked for: as the page said it, else "Better UI" asks a change, else the app's own guess.
      const ask = turnBody(args.ask, "(asked)");
      // The pictures the person showed the AI (Graview HQ feature:f-chat-pictures), kept on what they asked: a visitor's only where the owner allowed it.
      const askPictures = picturesGiven(ctx as never, args.askPictures, schema ? talkOfSchema(schema) : undefined);
      const intent: Intent = args.intent ?? (args.room === DESIGN_ROOM || args.door === "better" ? "change" : guessIntent(ask, { acts: acts?.() ?? [] }));
      const touches = touchesIn(ask, ctx.graph as never, (schema ?? ctx.schema) as AnySchema, about);
      ctx.addNode({
        ...common,
        id: askId,
        body: ask,
        ...(askPictures.length > 0 ? { pictures: askPictures } : {}),
        intent,
        ...(touches.length > 0 ? { touches } : {}),
        author: asker ?? "someone",
        ...(person?.name ? { authorName: person.name } : {}),
        authorKind: "human",
        at: now,
        ...(opener ? { replyTo: opener.id } : {}),
      } as never);
      const agentName = args.agent ?? (by?.kind === "agent" ? by.name : undefined) ?? "AI";
      ctx.addNode({
        ...common,
        id: ctx.freshId(`answer-${token}`, MESSAGE_KIND),
        body: turnBody(args.answer, "(no answer)"),
        author: by?.kind === "agent" && by.id ? by.id : "ai",
        authorName: agentName,
        authorKind: "agent",
        at: justAfter(now),
        replyTo: opener?.id ?? askId,
        ...(args.interaction ? { interaction: args.interaction } : {}),
        ...(args.outcome ? { outcome: args.outcome } : {}),
        ...(args.batches && args.batches.length > 0 ? { batches: args.batches } : {}),
        ...(args.entry ? { entry: args.entry } : {}),
      } as never);
    },
  });
  const settle = defineMutation(SETTLE_AI_TURN, {
    title: "Settle what the AI offered",
    description: "Say what became of what the AI offered in a conversation: taken, put away, undone.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["outcome", "batches", "entry"],
    idempotent: true,
    input: z.object({
      id: refTo([MESSAGE_KIND]),
      outcome: z.optional(z.enum(OUTCOMES)),
      batches: z.optional(z.array(z.string())),
      entry: z.optional(z.string()),
    }) as unknown as ClassicType<{ id: string; outcome?: string; batches?: string[]; entry?: string }>,
    describe: (args) => `Settle what the AI offered${args.outcome ? `: ${args.outcome}` : ""}`,
    apply(ctx, args) {
      const message = messageNamed(ctx as never, args.id);
      if (!isFrameworkRoom(message.room) || message.authorKind !== "agent") throw new ActRefusal("Only what the AI said in a conversation with it is settled.", "invalid");
      if (!theAi(ctx as never)) throw new ActRefusal("What the AI offered is settled by the app's AI, acting for the person who asked.", "forbidden");
      if (!asksIt(ctx as never, message)) throw new ActRefusal("Only whoever asked may settle what the AI offered them.", "forbidden");
      if (!entryIsFor(ctx as never, args.entry, servedAsker(message.asker))) throw new ActRefusal("What the AI offered is settled only for whoever asked it.", "forbidden");
      const patch: Record<string, unknown> = {};
      if (args.outcome !== undefined && args.outcome !== message.outcome) patch["outcome"] = args.outcome;
      if (args.batches !== undefined && args.batches.join("\u0000") !== (message.batches ?? []).join("\u0000")) patch["batches"] = args.batches;
      if (args.entry !== undefined && args.entry !== message.entry) patch["entry"] = args.entry;
      if (Object.keys(patch).length > 0) ctx.patchNode(args.id, patch);
    },
  });
  const share = defineMutation(SHARE_CONVERSATION, {
    title: "Share the conversation",
    description: "Let the app's editors, or everybody, read a conversation you had with the AI; or keep it to yourself again.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["shared"],
    idempotent: true,
    input: z.object({ id: refTo([MESSAGE_KIND]), with: z.enum(["editors", "everyone", "nobody"]) }) as unknown as ClassicType<{ id: string; with: "editors" | "everyone" | "nobody" }>,
    describe: (args) => (args.with === "nobody" ? "Keep the conversation to yourself" : args.with === "editors" ? "Share the conversation with the app's editors" : "Share the conversation with everybody"),
    apply(ctx, args) {
      const opener = openerOf(ctx as never, args.id);
      if (!asksIt(ctx as never, opener)) throw new ActRefusal("Only whoever asked may share a conversation with the AI.", "forbidden");
      const shared = args.with === "nobody" ? undefined : args.with;
      for (const message of threadMessages(ctx as never, opener)) if (message.shared !== shared) ctx.patchNode(message.id, { shared });
    },
  });
  const switchIntent = defineMutation(SET_MESSAGE_INTENT, {
    title: "Say what the message is",
    description: "Switch what a message is — a question, something to do, a change to the app, a request to the owners, a problem report or talk. Its author's, a moderator's or the host's.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["intent"],
    idempotent: true,
    input: z.object({ id: refTo([MESSAGE_KIND]), intent: z.enum(INTENTS as unknown as [Intent, ...Intent[]]) }) as unknown as ClassicType<{ id: string; intent: Intent }>,
    describe: (args) => `Say the message is ${args.intent}`,
    apply(ctx, args) {
      const message = messageNamed(ctx as never, args.id);
      if (message.removed) throw new ActRefusal("That message was removed.", "invalid");
      const room = rooms[message.room];
      const mine = ownMessage(ctx as never, message) || (isFrameworkRoom(message.room) && asksIt(ctx as never, message));
      if (!mine && ctx.by?.system !== true && !moderates(room, ctx.by)) throw new ActRefusal("Only whoever said it, or the app, may say what a message is.", "forbidden");
      if (room?.to === "owners" && args.intent !== "request" && args.intent !== "report") throw new ActRefusal(`What is said in ${room.title} is a request or a report.`, "invalid");
      if (message.intent !== args.intent) ctx.patchNode(args.id, { intent: args.intent });
    },
  });
  /** A message of a room to the owners, as the host or the owners name it (`ownerRolesOf`); anybody else is refused, a member whose role may change everything but who is no owner included. */
  const ownersMessage = (ctx: MutationContext<AnySchema>, id: string, what: string, may: string): { readonly message: MessageRecord; readonly room: RoomDeclaration } => {
    const message = messageNamed(ctx, id);
    const room = rooms[message.room];
    if (room?.to !== "owners") throw new ActRefusal(`Only a message in a room to the owners ${what}.`, "invalid");
    if (!(ctx.by?.system === true || (!talksAsVisitorSeat(ctx.by) && (owners === "*" || owners.some((role) => rolesListed(ctx.by?.roles).includes(role)))))) throw new ActRefusal(`Only the app's owners, or its host, may ${may}.`, "forbidden");
    return { message, room };
  };
  const setStatus = defineMutation(SET_REQUEST_STATUS, {
    title: "Say where the request stands",
    description: "Mark a request to the owners open, planned or done: whoever asked and the owners see it on the conversation. The host's or the owners'.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["status"],
    idempotent: true,
    input: z.object({ id: refTo([MESSAGE_KIND]), status: z.enum(REQUEST_STATUSES as unknown as [RequestStatus, ...RequestStatus[]]) }) as unknown as ClassicType<{ id: string; status: RequestStatus }>,
    describe: (args) => `Mark the request ${args.status}`,
    apply(ctx, args) {
      const { message } = ownersMessage(ctx as never, args.id, "has a status", "say where a request stands");
      // The status is the thread's: kept on the message it began with, whichever of its messages was named.
      const opener = threadOpener(ctx as never, message);
      if (opener.status !== args.status) ctx.patchNode(opener.id, { status: args.status });
    },
  });
  const hide = defineMutation(HIDE_MESSAGE, {
    title: "Hide the message",
    description: "Hold back a message in a room to the owners: shown to nobody, whoever said it and the owners alike, and told to nobody. The host's or the owners'; the host's own seat, which still reads it, shows it again with hidden false.",
    subject: { kinds: [MESSAGE_KIND], arg: "id" },
    writes: ["hidden"],
    idempotent: true,
    input: z.object({ id: refTo([MESSAGE_KIND]), hidden: z.optional(z.boolean()) }) as unknown as ClassicType<{ id: string; hidden?: boolean }>,
    describe: (args) => (args.hidden === false ? "Show the message again" : "Hide the message"),
    apply(ctx, args) {
      const { message } = ownersMessage(ctx as never, args.id, "is hidden", "hide a message");
      const hidden = args.hidden === false ? undefined : true;
      if (message.hidden !== hidden) ctx.patchNode(message.id, { hidden });
    },
  });
  const all = [keep, settle, share, switchIntent, setStatus, hide];
  for (const act of all) FRAMEWORK.add(act);
  return all as unknown as AnyMutationDefinition<AnySchema>[];
}

/** The message a thread began with: up the replies from this one, in its room, as far as the seat can read and stopping under a hidden one, so the status stands where whoever asked and the owners see the thread begin. */
function threadOpener(ctx: MutationContext<AnySchema>, message: MessageRecord): MessageRecord {
  let at = message;
  const passed = new Set<string>([at.id]);
  while (at.replyTo !== undefined && !passed.has(at.replyTo)) {
    const up = ctx.graph.getNode(at.replyTo) as unknown as MessageRecord | undefined;
    if (!up || up.kind !== MESSAGE_KIND || up.room !== message.room || up.hidden === true) break;
    passed.add(up.id);
    at = up;
  }
  return at;
}

/** The grant that lets the acts be run: each room says who it admits, and the acts hold to it. */
export const ROOMS_GRANT: Grant = {
  roles: "*",
  // Each room says whether a signed-out visitor is let in (`talk.visitors`, `room.post`): the acts hold to it, so the grant reaches them too.
  visitors: true,
  mutations: [...ROOM_ACTS, ...AI_ROOM_ACTS],
  kinds: "*",
  describe: "Whoever a room lets in may post in it, and change or take out what they said; everybody may keep and share their own conversations with the AI.",
};
FRAMEWORK.add(ROOMS_GRANT);

/** Each room's sight over its messages: its readers, and a thread's messages only where the record is seen too. */
export function roomSights(rooms: AppRooms, policy?: Policy): Sight[] {
  return Object.entries(rooms).flatMap(([id, room]) => (room.to === "owners" ? ownersSights(id, room, policy) : [framework({
    roles: room.read ?? "*",
    kinds: [MESSAGE_KIND],
    where: { field: "room", is: [id] },
    ...(room.about ? { follows: "about" } : {}),
    describe: `${room.read ? `Only ${rolesSaid(room.read)}` : "Everybody"} may read ${room.title}${room.about === ANY_RECORD ? ", and only on a record they can see" : room.about ? `, and only on ${withArticle(room.about)} they can see` : ""}.`,
  } as Sight)]));
}

/** What a room to the owners shows nobody: a message its host or its owners hid (`graview:hide-message`). */
const HELD_BACK = { field: "hidden", is: [true] } as const;

/** A room to the owners' sights: each conversation by whoever began it, and by the app's editors (who may also be limited by the room's `read`), never a hidden message. */
function ownersSights(id: string, room: RoomDeclaration, policy: Policy | undefined): Sight[] {
  const editors = editorRolesOf(policy);
  const readers = room.read ? (editors === "*" ? room.read : editors.filter((role) => room.read!.includes(role))) : editors;
  return [
    framework({ roles: "*", kinds: [MESSAGE_KIND], where: { field: "room", is: [id] }, unless: HELD_BACK, mine: "asker", describe: `A conversation in ${room.title} is seen by whoever began it, but for what its host held back.` } as Sight),
    ...(readers === "*" || readers.length > 0 ? [membersOnly(framework({ roles: readers, kinds: [MESSAGE_KIND], where: { field: "room", is: [id] }, unless: HELD_BACK, describe: `The app's owners read ${room.title}, but for what its host held back.` } as Sight))] : []),
  ];
}

/** A part of the policy the framework folded in, known as such. */
function framework<T extends object>(part: T): T {
  FRAMEWORK.add(part);
  return part;
}

/**
 * WHO MAY CHANGE EVERYTHING IN THE APP: the roles a grant of every act
 * names, which "Share with the app's editors" shares a conversation with.
 * Everybody, without a policy or with a grant of every act to everybody.
 */
export function editorRolesOf(policy: Policy | undefined): readonly string[] | "*" {
  if (!policy) return "*";
  const whole = policy.grants.filter((grant) => !FRAMEWORK.has(grant) && grant.mutations === "*" && !grant.self && !grant.ownEnd && !grant.heldIn && (grant.kinds === undefined || grant.kinds === "*"));
  if (whole.some((grant) => grant.roles === "*")) return "*";
  return [...new Set(whole.flatMap((grant) => grant.roles as readonly string[]))];
}

export { OWNER_ROLE };

/**
 * THE APP'S OWNERS (Graview HQ feature:f-framework-act-names-never-break-apps):
 * who may say where a request to the owners stands and hide a message
 * there. A seat holding the `owner` role, always; where the policy names
 * no `owner` role, also the roles that may change everything
 * (`editorRolesOf`), as an app with a keeper and no owner has. Where the
 * policy names one, a role that may change everything is no owner: a
 * "planner" beside an "owner" is refused.
 */
export function ownerRolesOf(policy: Policy | undefined): readonly string[] | "*" {
  const named = new Set([...(policy?.roles ?? []), ...(policy?.grants ?? []).filter((grant) => !FRAMEWORK.has(grant) && grant.roles !== "*").flatMap((grant) => grant.roles as readonly string[])]);
  if (named.has(OWNER_ROLE)) return [OWNER_ROLE];
  const editors = editorRolesOf(policy);
  return editors === "*" ? "*" : [...new Set([OWNER_ROLE, ...editors])];
}

/**
 * The app's owners as a store's policy says them, where the framework's
 * rooms were folded in: the framework's own grants set aside, and a policy
 * of nothing else read as no policy, as `graview:set-request-status` reads
 * the app's own (`unfoldedApp`).
 */
export function ownerRolesOfFolded(policy: Policy | undefined): readonly string[] | "*" {
  if (!policy) return ownerRolesOf(undefined);
  const made = policy.grants.every((grant) => FRAMEWORK.has(grant)) && (policy.sees ?? []).every((sight) => FRAMEWORK.has(sight));
  return ownerRolesOf(made ? undefined : { ...policy, grants: policy.grants.filter((grant) => !FRAMEWORK.has(grant)) });
}

/**
 * THE SIGHTS OVER THE FRAMEWORK'S ROOMS: a conversation with the AI is its
 * asker's alone; shared, it is seen by the app's editors who joined the app
 * (never a visitor, nor a person on a link who is not a member, whatever
 * their roles) or by everybody. Nobody else sees it — an owner included —
 * unless it is shared.
 */
/**
 * PAGE COPY'S EDIT, GRANTED TO THE ROLES IT NAMES (Graview HQ
 * feature:f-site-starter-and-site-mode): a kind marked `content` has its
 * derived edit (`edit-<kind>`) granted to `content.editableBy`, on that kind
 * alone, so it needs no act of its own. Folded in as the framework's, so the
 * declaration written back (`toDocument`) says `content`, not the grant.
 */
const capitalized = (said: string): string => said.charAt(0).toUpperCase() + said.slice(1);

export function withContentGrants(policy: Policy | undefined, schema: AnySchema, taken: ReadonlySet<string> = new Set()): Policy | undefined {
  if (!policy) return policy;
  const marked = schema.definitions.flatMap((definition) => {
    const roles = (definition as { readonly content?: { readonly editableBy?: readonly string[] } }).content?.editableBy ?? [];
    // Only the edit the framework derives: an app's own act by that name (or a kind the host keeps) is not widened by the mark.
    if (taken.has(`edit-${definition.kind}`) || definition.host !== undefined) return [];
    return roles.length > 0 ? [{ kind: definition.kind, roles, noun: (definition as { readonly noun?: string }).noun ?? definition.kind }] : [];
  });
  if (marked.length === 0) return policy;
  const grants = marked.map((one) => framework({ roles: [...one.roles], mutations: [`edit-${one.kind}`], kinds: [one.kind], describe: `${capitalized(rolesSaid([...one.roles]))} may change the words of ${withArticle(one.noun)}.` } as Grant));
  return { ...policy, grants: [...policy.grants, ...grants] };
}

export function frameworkRoomSights(policy: Policy | undefined): Sight[] {
  const editors = editorRolesOf(policy);
  return [
    framework({ roles: "*", kinds: [MESSAGE_KIND], where: { field: "room", is: [...FRAMEWORK_ROOMS] }, mine: "asker", describe: "A conversation with the AI is seen by whoever asked it." } as Sight),
    framework({ roles: "*", kinds: [MESSAGE_KIND], where: { field: "shared", is: ["everyone"] }, follows: "about", describe: "A conversation with the AI shared with everybody is seen by everybody who may see what it is about." } as Sight),
    ...(editors === "*" || editors.length > 0 ? [membersOnly(framework({ roles: editors, kinds: [MESSAGE_KIND], where: { field: "shared", is: ["editors"] }, follows: "about", describe: "A conversation with the AI shared with the app's editors is seen by those of them who joined the app and may see what it is about." } as Sight))] : []),
  ];
}

/**
 * THE POLICY WITH ITS ROOMS FOLDED IN. Without a policy, nothing of the
 * app's own is kept from anybody; the framework's rooms bring a policy
 * that sees everything else as before and keeps each conversation with the
 * AI to whoever asked it.
 */
export function roomsPolicy(policy: Policy | undefined, rooms: AppRooms, kinds: readonly string[], taken: ReadonlySet<string> = new Set(), personas = false): Policy | undefined {
  // No policy: the app's members may do everything, and people who came by its link read (`permits`); a room's acts are the rooms grant's, which says who it lets in.
  const base: Policy = policy ?? { grants: [framework({ roles: "*", mutations: "*" } as Grant)] };
  // A persona's two acts (Graview HQ feature:f-mention-any-marked-kind-and-act-as): open to every seat, each refusing whoever is not the persona's owner or their agent.
  const acts = [...(Object.keys(rooms).length > 0 ? ROOM_ACTS : []), ...AI_ROOM_ACTS, ...(personas ? PERSONA_ACTS : [])];
  const grant = taken.size === 0 && acts.length === ROOMS_GRANT.mutations.length ? ROOMS_GRANT : framework({ ...ROOMS_GRANT, mutations: acts.filter((act) => !taken.has(act)) } as Grant);
  const grants = base.grants.some((one) => FRAMEWORK.has(one) && one.mutations !== "*") ? base.grants : [...base.grants, grant];
  const sights = base.sees?.length ? base.sees : [framework({ roles: "*", kinds: kinds.filter((kind) => kind !== MESSAGE_KIND), describe: "Everybody sees everything else here." } as Sight)];
  return { ...base, grants, sees: [...sights.filter((sight) => !sight.kinds.includes(MESSAGE_KIND)), ...roomSights(rooms, policy), ...frameworkRoomSights(policy)] };
}

/**
 * FOLD AN APP'S ROOMS IN: its schema with the message kind, its acts with
 * the three a declared room brings and the three every app's conversations
 * with the AI need, and its policy with their grant and sights (a host
 * turns chat off where it opens the store, `chat: false`). One already folded, and one
 * that declares a `message` kind of its own (which `graview check` refuses
 * where it declares rooms, `room-kind-taken`, and warns of where it does
 * not, `ai-room-kind-taken`) come back as they are — and a store will not
 * open such an app over the conversations the framework already keeps for
 * it, nor read them as the app's own records (`refuseKeptTalkTaken`).
 */
export function withRooms<A extends GraviewApp<AnySchema>>(app: A): A {
  if (UNFOLDED.has(app) || !app.schema?.tryDefinition) return app;
  if (app.schema.tryDefinition(MESSAGE_KIND)) return app;
  return foldRooms(app, app.rooms ?? {});
}

/** The apps folded with a persona kind where acting as a persona was not loaded (`persona-acts-not-loaded`). */
const WITHOUT_PERSONAS = new WeakSet<object>();
export const foldedWithoutPersonas = (app: object): boolean => WITHOUT_PERSONAS.has(app);

/** The folded app a schema was folded for: what a store opened on it with `talk` folds again (`withTalk`). */
const FOLDED_OF_SCHEMA = new WeakMap<object, GraviewApp<AnySchema>>();

/** The app a store's schema was folded for, by `withRooms` or `withTalk`; undefined for a schema no fold made. */
export const foldedAppOfSchema = (schema: object): GraviewApp<AnySchema> | undefined => FOLDED_OF_SCHEMA.get(schema);

/**
 * FOLD THESE ROOMS INTO AN APP NOT YET FOLDED: `withRooms` with its own
 * rooms, and `withTalk` with the host's merged in (Graview HQ
 * feature:f-talk-to-the-app) — the app before the fold stays the one its
 * author declared, whatever rooms the host brought.
 */
export function foldRooms<A extends GraviewApp<AnySchema>>(app: A, rooms: AppRooms, talk?: TalkSettings): A {
  const kind = messageKind(rooms, talk);
  const schema = createSchema([...app.schema.definitions, kind] as never, (app.schema as { readonly computed?: never }).computed) as unknown as A["schema"];
  const taken = new Set((app.mutations ?? []).map((mutation) => mutation.name));
  const own = (app.mutations ?? []).map((mutation) => ({ name: mutation.name, title: (mutation as { readonly title?: string }).title }));
  const editors = editorRolesOf(app.policy);
  const personas = PERSONAS.acts?.(schema as AnySchema) ?? [];
  for (const act of personas) FRAMEWORK.add(act);
  const acts = [...(Object.keys(rooms).length > 0 ? roomActs(rooms, schema as AnySchema, { acts: () => own, editors, ...(talk ? { talk } : {}) }) : []), ...aiRoomActs(schema as AnySchema, rooms, () => own, editors, ownerRolesOf(app.policy)), ...personas].filter((act) => !taken.has(act.name));
  // An act of the app's own by one of these names (`room-act-taken`) is not widened by the rooms' grant.
  const policy = withContentGrants(roomsPolicy(app.policy, rooms, schema.kinds as readonly string[], taken, personas.length > 0), schema as AnySchema, taken);
  const folded = { ...app, schema, mutations: [...(app.mutations ?? []), ...acts], ...(policy ? { policy } : {}) } as A;
  UNFOLDED.set(folded, app);
  FOLDED_OF_SCHEMA.set(schema, folded);
  // A persona kind folded where acting as one was not loaded: said by graview check and the compile, never dropped quietly.
  if (!PERSONAS.acts && personaKindsOf(schema as AnySchema).length > 0) {
    WITHOUT_PERSONAS.add(folded);
    WITHOUT_PERSONAS.add(app);
  }
  return folded;
}

/**
 * A SNAPSHOT WITHOUT ITS TALK: every message taken out, for a copy that is
 * not this app's own history — a template, a remix, an export for
 * strangers. What people said to each other stays with the app it was said
 * in.
 */
export function withoutTalk<T extends { readonly nodes: readonly { readonly id: string; readonly kind: string }[]; readonly edges: readonly { readonly from: string; readonly to: string }[] }>(snapshot: T): T {
  const talk = new Set(snapshot.nodes.filter((node) => node.kind === MESSAGE_KIND).map((node) => node.id));
  if (talk.size === 0) return snapshot;
  return { ...snapshot, nodes: snapshot.nodes.filter((node) => !talk.has(node.id)), edges: snapshot.edges.filter((edge) => !talk.has(edge.from) && !talk.has(edge.to)) };
}
