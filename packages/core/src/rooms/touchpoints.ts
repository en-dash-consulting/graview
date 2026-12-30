import { writesOf, type Primitive } from "../graph/primitives.js";
import type { Policy, Principal } from "../permissions/types.js";
import { personOf } from "../permissions/policy.js";
import type { AnySchema } from "../schema/schema.js";
import { editorRolesOf, roomsOfSchema } from "./kind.js";
import { allMessages, askerSeenAs, mayReadAiTurn, talkSeatOf, talkSeenBy, threadRootOf } from "./read.js";
import { MESSAGE_KIND, roomKey, type MessageRecord } from "./shape.js";
import { touchesIn } from "./touches.js";

/*
 * TOUCHPOINTS: WHAT A CONVERSATION TOUCHED (Graview HQ
 * feature:f-talk-to-the-app). Every message has them — the record it is
 * about, the records it names (`touches`: an `@` mention or a link), and,
 * for the AI's answer, the records its batches changed (an AI turn is kept
 * with the batches it made, so this is exact) — and a thread has the union
 * of its messages'. What a face lights on the Map and badges elsewhere.
 * Handed a seat, each is read as that seat is served the app: a record it
 * may not see is never returned, nor anything of a message it may not read.
 */

/** How a record was touched: said about, named in the words, or changed by the AI's batches. */
export type TouchKind = "about" | "mentioned" | "changed";

/** The records a message or a thread touched, by how, each once; `all` is every one of them, in that order. */
export interface Touchpoints {
  readonly about: readonly string[];
  readonly mentioned: readonly string[];
  readonly changed: readonly string[];
  readonly all: readonly string[];
}

interface GraphLike {
  getNode(id: string): unknown;
  nodesOfKind(kind: string): readonly unknown[];
}

/** What the touchpoints are read from: a store (or its graph, schema and log). With `seenBy`, a seat's sight is honored. */
export interface TalkStore {
  readonly graph: GraphLike;
  readonly schema?: AnySchema;
  /** Who the app's owners are (`editorRolesOf`): who reads a room to the owners beside whoever began each conversation. */
  readonly policy?: Policy;
  readonly log?: { all(): readonly { readonly batch: string; readonly primitives: readonly Primitive[] }[] };
  seenBy?(principal: Principal): { readonly graph: GraphLike };
}

/** The store as a seat is served it; the store itself with no seat. */
const NOTHING: GraphLike = { getNode: () => undefined, nodesOfKind: () => [] };
/** Handed a seat but no way to serve it, nothing: a seat is never told what its sight was not asked of. */
const viewOf = (store: TalkStore, seat: Principal | undefined): GraphLike => {
  if (!seat) return store.graph;
  if (!store.seenBy) return NOTHING;
  // A room to the owners as the seat reads it, whatever graph the store serves it (`mayReadToOwners`).
  return talkSeenBy(store.seenBy(seat).graph, store.schema ? roomsOfSchema(store.schema) : undefined, seat, editorRolesOf(store.policy));
};

/** The records each batch changed, from the log, kept per log for as long as the log does not grow. */
const BATCHES = new WeakMap<object, { readonly length: number; readonly byBatch: ReadonlyMap<string, readonly string[]> }>();
function batchRecords(store: TalkStore): ReadonlyMap<string, readonly string[]> {
  const log = store.log;
  if (!log) return new Map();
  const ops = log.all();
  const held = BATCHES.get(log);
  if (held && held.length === ops.length) return held.byBatch;
  const byBatch = new Map<string, string[]>();
  for (const op of ops) {
    const ids = byBatch.get(op.batch) ?? [];
    for (const primitive of op.primitives) for (const id of writesOf(primitive)) if (!ids.includes(id)) ids.push(id);
    byBatch.set(op.batch, ids);
  }
  BATCHES.set(log, { length: ops.length, byBatch });
  return byBatch;
}

/** A record a seat is shown, never a message: what a touchpoint may be. */
const shownRecord = (graph: GraphLike, id: string): boolean => {
  const node = graph.getNode(id) as { readonly kind?: string } | undefined;
  return node !== undefined && node.kind !== MESSAGE_KIND;
};

/** The touchpoints of one message against a graph, as read already. */
function touchOf(message: MessageRecord, graph: GraphLike, store: TalkStore, batches: () => ReadonlyMap<string, readonly string[]>): Touchpoints {
  const about = message.about !== undefined && shownRecord(graph, message.about) ? [message.about] : [];
  const named = message.touches ?? (store.schema ? touchesIn(message.body, graph, store.schema, message.about) : []);
  const mentioned = named.filter((id) => !about.includes(id) && shownRecord(graph, id));
  const changed = message.batches && message.batches.length > 0 ? [...new Set(message.batches.flatMap((batch) => batches().get(batch) ?? []))].filter((id) => shownRecord(graph, id)) : [];
  return { about, mentioned, changed, all: [...new Set([...about, ...mentioned, ...changed])] };
}

const NONE: Touchpoints = { about: [], mentioned: [], changed: [], all: [] };

/** Many touchpoints as one, each record once, in the order first touched. */
function union(all: readonly Touchpoints[]): Touchpoints {
  const about = [...new Set(all.flatMap((one) => one.about))];
  const mentioned = [...new Set(all.flatMap((one) => one.mentioned))];
  const changed = [...new Set(all.flatMap((one) => one.changed))];
  return { about, mentioned, changed, all: [...new Set([...about, ...mentioned, ...changed])] };
}

/** Whether a seat reads a message: served it, and — for a conversation with the AI — its asker or shared with them. */
const reads = (graph: GraphLike, message: MessageRecord, seat: Principal | undefined): boolean =>
  graph.getNode(message.id) !== undefined && (seat === undefined || mayReadAiTurn(message, readerOf(seat)));

/** Whom a seat's own conversations with the AI are kept under: a visitor's one visitor, else the person it acts for, else itself. */
function readerOf(seat: Principal): string | undefined {
  const talk = talkSeatOf(seat);
  return talk.visitor ? askerSeenAs(talk) : (seat.onBehalfOf ? personOf(seat)?.id : seat.id);
}

/**
 * THE RECORDS ONE MESSAGE TOUCHED: what it is about, what it names, and —
 * the AI's answer — what its batches changed. With a seat, only what that
 * seat may see, and nothing of a message it may not read.
 */
export function touchpointsOf(message: MessageRecord, store: TalkStore, seat?: Principal): Touchpoints {
  const graph = viewOf(store, seat);
  if (!reads(graph, message, seat)) return NONE;
  return touchOf(message, graph, store, () => batchRecords(store));
}

/** A thread or conversation's key, read: `room`, `room@record`, and either with `#message` for the replies under one message (`threadKey`). */
function parseKey(key: string): { readonly room: string; readonly about: string | undefined; readonly root: string | undefined } {
  const hash = key.lastIndexOf("#");
  const conversation = hash >= 0 ? key.slice(0, hash) : key;
  const root = hash >= 0 ? key.slice(hash + 1) : undefined;
  const at = conversation.indexOf("@");
  return { room: at >= 0 ? conversation.slice(0, at) : conversation, about: at >= 0 ? conversation.slice(at + 1) : undefined, root };
}

/** The messages a key names, as a seat reads them. */
function messagesOf(graph: GraphLike, key: string, seat: Principal | undefined): readonly MessageRecord[] {
  const { room, about, root } = parseKey(key);
  const messages = allMessages(graph).filter((message) => message.room === room && (message.about ?? undefined) === about && reads(graph, message, seat));
  if (root === undefined) return messages;
  const byId = new Map(messages.map((message) => [message.id, message] as const));
  return messages.filter((message) => threadRootOf(message, byId) === root);
}

/**
 * THE RECORDS A THREAD TOUCHED: the union over its messages. The key is a
 * thread's (`threadKey`: the replies under one message) or a whole room's
 * or record thread's (`roomKey`). With a seat, only what it may see.
 */
export function threadTouchpoints(store: TalkStore, key: string, seat?: Principal): Touchpoints {
  const graph = viewOf(store, seat);
  const batches = () => batchRecords(store);
  return union(messagesOf(graph, key, seat).filter((message) => !message.removed).map((message) => touchOf(message, graph, store, batches)));
}

/** One thread that touched a record, as a record's panel lists it. */
export interface ThreadTouch {
  /** The thread: its room, the record it is on, and the message it began with (`threadKey`). */
  readonly key: string;
  /** The room or record thread it is in (`roomKey`). */
  readonly conversation: string;
  readonly room: string;
  readonly about?: string;
  /** The message it began with. */
  readonly root: string;
  /** How it touched the record: said about, named, changed. */
  readonly via: readonly TouchKind[];
  /** When it was last added to. */
  readonly lastAt: string;
}

/**
 * EVERY THREAD THAT TOUCHED A RECORD, newest first: each message and the
 * replies under it whose touchpoints include the record. With a seat, only
 * threads it may read, and none at all where it may not see the record.
 */
export function threadsTouching(store: TalkStore, recordId: string, seat?: Principal): readonly ThreadTouch[] {
  const graph = viewOf(store, seat);
  if (!shownRecord(graph, recordId)) return [];
  const batches = () => batchRecords(store);
  const messages = allMessages(graph).filter((message) => reads(graph, message, seat));
  const byId = new Map(messages.map((message) => [message.id, message] as const));
  const threads = new Map<string, { root: MessageRecord; via: Set<TouchKind>; lastAt: string }>();
  for (const message of messages) {
    if (message.removed) continue;
    const touched = touchOf(message, graph, store, batches);
    const root = byId.get(threadRootOf(message, byId)) ?? message;
    const key = `${roomKey(root.room, root.about)}#${root.id}`;
    const via: TouchKind[] = [...(touched.about.includes(recordId) ? (["about"] as const) : []), ...(touched.mentioned.includes(recordId) ? (["mentioned"] as const) : []), ...(touched.changed.includes(recordId) ? (["changed"] as const) : [])];
    const thread = threads.get(key);
    if (thread) {
      for (const one of via) thread.via.add(one);
      if (message.at > thread.lastAt) thread.lastAt = message.at;
    } else threads.set(key, { root, via: new Set(via), lastAt: message.at });
  }
  const out: ThreadTouch[] = [];
  for (const [key, thread] of threads) {
    if (thread.via.size === 0) continue;
    const order: readonly TouchKind[] = ["about", "mentioned", "changed"];
    out.push({ key, conversation: roomKey(thread.root.room, thread.root.about), room: thread.root.room, ...(thread.root.about !== undefined ? { about: thread.root.about } : {}), root: thread.root.id, via: order.filter((one) => thread.via.has(one)), lastAt: thread.lastAt });
  }
  return out.sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : a.key < b.key ? -1 : 1));
}
