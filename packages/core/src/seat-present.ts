/**
 * WHAT A SEAT SERVED THE APP AS IT IS NOW IS SERVED BY (`servesPast`), and a
 * log's ops as what it keeps as Busy serves them: `@graview/core/serving`'s,
 * apart from `seen.ts`, which reaches them through `SERVING` (`serving-part.ts`).
 */
import { edgeId, type GraphEdge, type GraphSnapshot } from "./graph/types.js";
import type { Author, Operation } from "./ops/types.js";
import type { PresentNow, SeatLens, Latest } from "./ops/withheld.js";
import { noteLatest, presentOnly, sameValue as sameRecord } from "./ops/present-only.js";
import { busyOps } from "./ops/kept-busy.js";
import type { BusyMarks } from "./ops/busy-held.js";
import { actingAs, isSharedSeat, visitorAskerOf } from "./permissions/policy.js";
import type { Judged } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { suggestionsIn } from "./ops/suggestions.js";
import { sha256Hex } from "./sha256.js";
import { SOMEONE } from "./touches-said.js";
import { servesPast } from "./seat-past.js";
import { authoredBySeat, authorsApartKey, keepSeat, seatKeyOf, seatLens, touchedIds } from "./seen.js";

/** The app as it is now, as a seat is served it through `lens`: what a seat served nothing of the past is served the log by (`presentOnly`). */
export function presentNow(store: Pick<Judged, "graph" | "log"> & { readonly schema?: unknown }, principal: Principal, lens: Pick<SeatLens, "served">): PresentNow {
  const graph = store.graph as Judged["graph"] & { outEdges?(id: string): readonly GraphEdge[] };
  return {
    node: (id) => {
      const node = graph.getNode(id);
      return node ? (lens.served(node) as ReturnType<PresentNow["node"]>) : undefined;
    },
    linked: (edge) => {
      const key = edgeId(edge);
      return graph.outEdges?.(edge.from).some((one) => edgeId(one) === key) ?? false;
    },
    own: (op) => authoredBySeat(op.author, principal),
    someone: (author) => someoneFor(store.schema ?? store, author, store),
    batchApart: (batch) => `withheld:${sha256Hex(`${authorsApartKey(store.schema ?? store, store)}\u0000batch\u0000${batch}`).slice(0, 16)}`,
    waiting: (suggestion) => waitingIn(store.log).has(suggestion),
  };
}

/**
 * THE SUGGESTIONS A LOG HOLDS THAT STILL WAIT FOR AN ANSWER, by their op's
 * id. Kept as the log grows: only the ops that ask, vote, answer or take
 * back are held (`suggestionsIn` reads nothing else), and the answer is
 * read again only when one of them comes, or a suggestion's time is up.
 */
interface WaitingHeld {
  length: number;
  last: Operation | undefined;
  readonly asked: Operation[];
  ids: ReadonlySet<string>;
  /** When the first suggestion that waits runs out of time. */
  until: string | undefined;
}
const WAITING = new WeakMap<object, WaitingHeld>();
const NONE_WAITING: ReadonlySet<string> = new Set();
function waitingIn(reading: object): ReadonlySet<string> {
  // A reading that cannot be read from a place on (a seat's own, a page of it) says none waits: each is served withheld.
  if (!("opsFrom" in reading) || !("length" in reading)) return NONE_WAITING;
  const log = reading as { readonly length: number; opsFrom(seq: number): readonly Operation[] };
  let held = WAITING.get(log);
  // A log cut back, or written again: read again from the start.
  if (held && (held.length > log.length || (held.length > 0 && log.opsFrom(held.length - 1)[0] !== held.last))) held = undefined;
  if (!held) WAITING.set(log, (held = { length: 0, last: undefined, asked: [], ids: new Set(), until: undefined }));
  const now = new Date().toISOString();
  let moved = held.until !== undefined && held.until <= now;
  if (held.length < log.length) {
    const fresh = log.opsFrom(held.length);
    for (const op of fresh) {
      if (op.suggests === undefined && op.vote === undefined && op.undoes === undefined && op.lineage === undefined) continue;
      held.asked.push(op);
      moved = true;
    }
    held.length = log.length;
    held.last = fresh.at(-1) ?? held.last;
  }
  if (moved) {
    const waiting = suggestionsIn(held.asked, () => true, { now });
    held.ids = new Set(waiting.map((one) => one.id));
    held.until = waiting.reduce<string | undefined>((first, one) => (one.expiresAt !== undefined && (first === undefined || one.expiresAt < first) ? one.expiresAt : first), undefined);
  }
  return held.ids;
}

/** An author as a seat told no account is told it: its kind, and a name of its own in this store that no other store shares; the app's own actors, and the seat signed-out visitors share, as they are. */
function someoneFor(store: object, author: Author, held?: object): Author {
  // The seat every signed-out visitor shares is no account: which visitor it was is kept apart as it is served (`visitorsApart`).
  if (author.kind === "system" || isSharedSeat(author)) return author;
  const key = authorsApartKey(store, held);
  const seat = `${author.kind}\u0000${actingAs(author as Principal).id ?? ""}\u0000${visitorAskerOf(author as Principal) ?? ""}`;
  return { kind: author.kind, id: `someone~${sha256Hex(`${key}\u0000${seat}`).slice(0, 24)}`, name: SOMEONE.name };
}

/** A log's ops as `busyOp` serves them, kept while the log grows and nothing new is kept as Busy: one list for every seat it is served to, grown in place. */
const BUSY_ALL = new WeakMap<object, { readonly marks: BusyMarks; readonly first: Operation | undefined; length: number; last: Operation | undefined; readonly ops: Operation[] }>();
export function busyAll(log: object, marks: BusyMarks, all: readonly Operation[]): readonly Operation[] {
  const held = BUSY_ALL.get(log);
  if (held && held.marks === marks && held.first === all[0] && held.length <= all.length && (held.length === 0 || all[held.length - 1] === held.last)) {
    if (held.length < all.length) {
      for (const op of busyOps(all.slice(held.length), marks)) held.ops.push(op);
      held.length = all.length;
      held.last = all.at(-1);
    }
    return held.ops;
  }
  const ops = [...busyOps(all, marks)];
  BUSY_ALL.set(log, { marks, first: all[0], length: all.length, last: all.at(-1), ops });
  return ops;
}

/** A checkpoint's graph as a seat served the app as it is now is served it (`servesPast`): the records it holds as they are now, and the links there now between them; the graph as it is otherwise. */
export function presentBase(base: GraphSnapshot, lens: SeatLens): GraphSnapshot {
  const now = lens.present;
  if (!now) return base;
  const nodes = base.nodes.filter((node) => {
    const present = now.node(node.id);
    return present !== undefined && sameRecord(present, node);
  });
  const kept = new Set(nodes.map((node) => node.id));
  return { ...base, nodes, edges: base.edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to) && now.linked(edge)) };
}

/**
 * WHAT A SEAT'S SERVED LOG HOLDS OF THE PRESENT ALONE (`presentOnly`), for
 * a seat served nothing of the past. What is now moves only by an op: as
 * the served log grows, an op before is served again only where a new op
 * takes from it the last write of a field or a record (`noteLatest`), or
 * touches a record it touched, and a suggestion it is or votes on stops or
 * starts waiting; the new ones are served, and nothing else.
 */
interface PresentHeld {
  readonly from: readonly Operation[];
  length: number;
  out: Operation[];
  readonly latest: Latest;
  /** Where each record id is touched in `from`: the ops to serve again when one is taken away or put back. */
  readonly at: Map<string, number[]>;
  /** Where each suggestion, and each vote on one, is in `from`. */
  readonly suggested: Map<string, number[]>;
  waiting: ReadonlySet<string>;
}
const PRESENT = new WeakMap<object, Map<string, PresentHeld>>();
export function presentServed(store: Judged, principal: Principal, ops: readonly Operation[]): readonly Operation[] {
  if (servesPast(principal)) return ops;
  let seats = PRESENT.get(store.log);
  if (!seats) PRESENT.set(store.log, (seats = new Map()));
  const key = seatKeyOf(principal);
  const lens = seatLens(store, principal);
  let held = seats.get(key);
  // A list the served log made anew, or cut back: served again whole.
  if (held && (held.from !== ops || held.length > ops.length)) held = undefined;
  const waiting = waitingIn(store.log);
  if (!held) {
    held = { from: ops, length: 0, out: [], latest: { fields: new Map(), adds: new Map(), edges: new Map() }, at: new Map(), suggested: new Map(), waiting };
    keepSeat(seats, key, held);
  }
  if (held.length === ops.length && held.waiting === waiting) return held.out;
  const again = new Set<number>();
  // A suggestion that stopped or started waiting, and the votes on it.
  if (held.waiting !== waiting) {
    for (const [id, places] of held.suggested) if (held.waiting.has(id) !== waiting.has(id)) for (const at of places) again.add(at);
    held.waiting = waiting;
  }
  const from = held.length;
  for (let at = from; at < ops.length; at++) {
    const op = ops[at]!;
    for (const was of noteLatest(held.latest, op, at)) again.add(was);
    for (const primitive of op.primitives) {
      // A record taken away, or put back: every op that touched it is served again.
      if (primitive.op === "remove-node" || primitive.op === "add-node") for (const was of held.at.get(primitive.node.id) ?? []) again.add(was);
      // A record written: the change that added it, which adds it as it is now.
      else if (primitive.op === "patch-node" || primitive.op === "splice-text") {
        const added = held.latest.adds.get(primitive.id);
        if (added !== undefined && added !== at) again.add(added);
      }
    }
    for (const id of touchedIds([op])) {
      let list = held.at.get(id);
      if (!list) held.at.set(id, (list = []));
      list.push(at);
    }
    const suggestion = op.suggests !== undefined ? op.id : op.vote?.suggestion;
    if (suggestion !== undefined) {
      let list = held.suggested.get(suggestion);
      if (!list) held.suggested.set(suggestion, (list = []));
      list.push(at);
    }
  }
  const serve = (at: number): Operation => presentOnly([ops[at]!], lens, shifted(held!.latest, at))[0]!;
  // Served anew where an op before moves, so what reads it after (`visitorsApart`, `copyOf`) reads it again.
  if (again.size > 0) {
    held.out = [...held.out];
    for (const at of again) if (at < from) held.out[at] = serve(at);
  }
  for (let at = from; at < ops.length; at++) held.out.push(serve(at));
  held.length = ops.length;
  return held.out;
}

/** The latest writes of a whole list, read for one op of it served alone: its place in the list is its place in the one-op list handed with it. */
function shifted(latest: Latest, at: number): Latest {
  const only = (map: Map<string, number>) => ({ get: (key: string) => (map.get(key) === at ? 0 : map.has(key) ? -1 : undefined) }) as unknown as Map<string, number>;
  return { fields: only(latest.fields), adds: only(latest.adds) };
}

