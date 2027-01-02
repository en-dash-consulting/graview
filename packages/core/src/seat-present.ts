/**
 * WHAT A SEAT SERVED THE APP AS IT IS NOW IS SERVED BY (`servesPast`):
 * `@graview/core/serving/present`'s, apart from `seen.ts`, which reaches it
 * through `SERVING.present` (`serving-part.ts`).
 */
import { edgeId, type GraphEdge, type GraphSnapshot } from "./graph/types.js";
import type { Author, Operation } from "./ops/types.js";
import type { BusyMarks } from "./ops/busy-held.js";
import type { PresentNow, SeatLens, Latest, TalkApart } from "./ops/withheld.js";
import { isUnset, type Primitive } from "./graph/primitives.js";
import { MESSAGE_KIND } from "./rooms/shape.js";
import { noteLatest, peopleApart, presentOnly, sameValue as sameRecord } from "./ops/present-only.js";
import { actingAs, cameByLink, isSharedSeat, visitorAskerOf, visitorShaped } from "./permissions/policy.js";
import type { Judged } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { suggestionsIn } from "./ops/suggestions.js";
import { sha256Hex } from "./sha256.js";
import { SOMEONE } from "./touches-said.js";
import { keepsRemoved, servesPast } from "./seat-past.js";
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
    batchApart: (batch) => batchApartIn(store, batch),
    ownsBatch: (batch) => (store.log as { opsInBatch?(batch: string): readonly Operation[] } | undefined)?.opsInBatch?.(batch).some((op) => authoredBySeat(op.author, principal)) ?? false,
    waiting: (suggestion) => waitingIn(store.log).has(suggestion),
  };
}

/** A batch as a seat told no session but its own is told it (`PresentNow.batchApart`): the same name for one batch within this store, and none it may tie to a session. */
export function batchApartIn(store: object, batch: string): string {
  const key = authorsApartKey((store as { readonly schema?: object }).schema ?? store, store);
  let said = BATCHES_APART.get(store);
  if (!said || said.key !== key) BATCHES_APART.set(store, (said = { key, names: new Map() }));
  let name = said.names.get(batch);
  if (name === undefined) said.names.set(batch, (name = `withheld:${sha256Hex(`${key}\u0000batch\u0000${batch}`).slice(0, 16)}`));
  return name;
}
/** Each batch said apart once a store and key (`batchApartIn`). */
const BATCHES_APART = new WeakMap<object, { readonly key: string; readonly names: Map<string, string> }>();

/**
 * WHAT IS KEPT AS BUSY, SERVED UNDER NO SESSION'S BATCH (`busyOp`): each op
 * a seat's served log holds withheld because it is kept so, said under its
 * batch apart (`batchApartIn`) unless the change is the seat's own — as a
 * withheld op is to a seat served the app as it is now. `given` is what the
 * served ops stand in place of, one for one, and `busy` the same ops as what
 * is kept as Busy serves them (`busyOps`); `key`, the store the batch is said
 * apart in.
 */
export function busyBatchesApart(key: object, principal: Principal, given: readonly Operation[], served: readonly Operation[], busy: readonly Operation[]): readonly Operation[] {
  let out: Operation[] | undefined;
  // A batch any op of which the seat made is its own, whoever else wrote in it.
  const own = new Set(given.flatMap((op) => (authoredBySeat(op.author, principal) ? [op.batch] : [])));
  served.forEach((op, at) => {
    const was = given[at];
    if (!op.withheld || was === undefined || was.withheld || !busy[at]?.withheld || op.batch !== was.batch || own.has(was.batch)) return;
    (out ??= [...served])[at] = { ...op, batch: batchApartIn(key, op.batch) };
  });
  return out ?? served;
}

/** `busyBatchesApart` of a store's served log, kept while the list only grows. */
const BUSY_APART = new WeakMap<readonly Operation[], { readonly key: string; readonly marks: BusyMarks; readonly length: number; readonly out: readonly Operation[] }>();
export function busyApart(store: Judged, principal: Principal, all: readonly Operation[], served: readonly Operation[], busied: readonly Operation[], marks: BusyMarks): readonly Operation[] {
  const key = seatKeyOf(principal);
  const held = BUSY_APART.get(served);
  if (held && held.key === key && held.marks === marks && held.length === served.length) return held.out;
  const out = busyBatchesApart(store, principal, all, served, busied);
  BUSY_APART.set(served, { key, marks, length: served.length, out });
  return out;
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
  // The seat every signed-out visitor shares is no account: which visitor it was is kept apart as it is served (`visitorsApart`); an agent acting for it is.
  if (author.kind === "system" || (isSharedSeat(author) && !author.onBehalfOf)) return author;
  // A name already said apart is said once, and nothing else with it.
  if (author.id?.startsWith("someone~")) return { kind: author.kind, id: author.id, name: SOMEONE.name };
  const key = authorsApartKey(store, held);
  const seat = `${author.kind}\u0000${actingAs(author as Principal).id ?? ""}\u0000${visitorAskerOf(author as Principal) ?? ""}`;
  return { kind: author.kind, id: `someone~${sha256Hex(`${key}\u0000${seat}`).slice(0, 24)}`, name: SOMEONE.name };
}

/** An author as a seat told no account is told it in this store (`someoneFor`). */
export const someoneIn = (store: object, author: Author): Author => someoneFor((store as { readonly schema?: object }).schema ?? store, author, store);

/** What `fieldsApart` is told of a record of any other kind: a field whose whole value is a seat the log names is that seat's. */
const SEAT_HELD = "\u0000seat";
/** The fields of a message that name a seat: who said it, settled or set aside its thread, asked the AI, or whom its agent acted for. */
const TALK_SEATS: ReadonlySet<string> = new Set(["author", "resolvedBy", "archivedBy", "asker", "onBehalfOf"]);
/** What a message's seat fields hold that names no account: a seat said as its kind, nobody, or the app's AI. */
const NO_ACCOUNT: ReadonlySet<string> = new Set(["someone", "ai", "human", "agent", "system"]);
/** The field a persona keeps who acts as it in: a seat (`PERSONA_HELD_FIELDS`). */
const PERSONA_HOLDER = "heldBy";
const PERSONA_HOLDER_NAME = "heldByName";
const PERSONA_FOR = "heldFor";
/** Who acts as a persona, where it gave no name. */
const AN_AGENT = "An agent";
/** What a message carries of the asker's own changes: the batches the AI made for them, and the entry that says who they were. */
const ASKERS_OWN: ReadonlySet<string> = new Set(["batches", "entry"]);

/**
 * A ROOM'S MESSAGES AS A SEAT SERVED THE APP AS IT IS NOW IS SERVED THEM
 * (`servesPast`): told no account but its own, it is served each seat a
 * message names — who said it, settled or set aside its thread, asked the
 * AI, whom an agent acted for — as the name the changes' authors are said
 * by (`someone`): the same for one seat within this app, no other app's,
 * and nothing that leads back to the account. A seat that is a record of
 * the app's people is that record, judged by sight like any other. The
 * name said with it (`authorName`, `forName`) stays: the room shows it to
 * whoever reads it. What the AI made for whoever asked, and the entry that
 * says who they were, is the asker's alone. The changes that write a
 * message are served it the same way, in what they wrote and what was there
 * before.
 */
export function talkApart(principal: Principal, someone: (author: Author) => Author, person: (id: string) => boolean, schema?: { tryDefinition(kind: string): unknown }, seat?: (value: unknown) => boolean, quoted?: (text: string, said: (account: string) => string) => string, met: () => unknown = () => 0): TalkApart {
  // A kind declared a persona (`personaKind`): who holds it is a seat.
  const persona = (kind: string): boolean => (schema?.tryDefinition(kind) as { readonly persona?: boolean } | undefined)?.persona === true;
  // Came by the link, or judged as a seat that did (`keepsRemoved`).
  const linked = cameByLink(principal) || keepsRemoved(principal);
  const own = new Set<string>();
  for (const id of [principal.id, actingAs(principal).id, visitorAskerOf(principal)]) if (typeof id === "string") own.add(id);
  /** The records of the people a message was served naming as themselves: served again once one is gone. */
  let people: string[] | undefined;
  /** A seat field's value as the seat is served it. */
  const seatSaid = (field: string, value: unknown, kind: unknown): unknown => {
    // A name already said apart is said once: what is served may be served again. A visitor's is no account, and kept apart as it is (`visitorAskerOf`).
    if (typeof value !== "string" || isUnset(value) || own.has(value) || NO_ACCOUNT.has(value) || value.startsWith("someone~") || visitorShaped(value)) return value;
    if (person(value)) {
      people?.push(value);
      return value;
    }
    return someone({ kind: field === "author" && kind === "agent" ? "agent" : "human", id: value } as Author).id;
  };
  /** A text as the seat is served it: each seat it quotes said as the seat is where it is a whole value (`seatsApartIn`). */
  const textApart = (value: unknown): unknown => (quoted && typeof value === "string" ? quoted(value, (account) => seatSaid("", account, undefined) as string) : value);
  /** A value of a record of any other kind as the seat is served it: each seat the log names in it, however deep, said apart; the same value where nothing moves. */
  const seatsIn = (value: unknown): unknown => {
    if (value === null || typeof value !== "object") return seat?.(value) ? seatSaid("", value, undefined) : textApart(value);
    const entries = Object.entries(value);
    const said = entries.map(([, one]) => seatsIn(one));
    return said.every((one, at) => one === entries[at]![1]) ? value : Array.isArray(value) ? said : Object.fromEntries(entries.map(([key], at) => [key, said[at]]));
  };
  /** A message's fields, or what a change wrote of them, as served; the same object where nothing moves. A persona's (`personaOf`), its holder's seat alone. */
  const fieldsApart = <F extends Readonly<Record<string, unknown>>>(fields: F, kind: unknown, asker: unknown, personaOf = false): F => {
    let out: Record<string, unknown> | undefined;
    for (const field in fields) {
      if (!Object.hasOwn(fields, field)) continue;
      if (personaOf) {
        // Who acts as it is a seat: an agent's, said as the changes' authors are; its name, which the persona shows, stays.
        // But to a seat that came by the app's link, its name and whom it acts for are said as every other's: somebody (`someone`).
        const value = fields[field];
        const kept =
          field === PERSONA_HOLDER
            ? seatSaid("author", value, "agent")
            : linked && typeof value === "string" && !isUnset(value) && !value.startsWith("someone~") && !own.has(fields[PERSONA_HOLDER] as string)
              ? field === PERSONA_FOR
                ? someone({ kind: "human", id: value } as Author).id
                : field === PERSONA_HOLDER_NAME
                  ? SOMEONE.name
                  : value
              : value;
        const said = kept === value ? textApart(value) : kept;
        if (said === value) continue;
        (out ??= { ...fields })[field] = said;
        // A holder that gave no name was named by its seat: said as an agent.
        if (!linked && fields[PERSONA_HOLDER_NAME] === value) out[PERSONA_HOLDER_NAME] = AN_AGENT;
      } else if (TALK_SEATS.has(field) || kind === SEAT_HELD) {
        const said = kind === SEAT_HELD ? seatsIn(fields[field]) : seatSaid(field, fields[field], kind);
        if (said !== fields[field]) (out ??= { ...fields })[field] = said;
      } else if (ASKERS_OWN.has(field) && !(typeof asker === "string" && own.has(asker))) delete (out ??= { ...fields })[field];
      else {
        const said = textApart(fields[field]);
        if (said !== fields[field]) (out ??= { ...fields })[field] = said;
      }
    }
    return (out ?? fields) as F;
  };
  const made = new WeakMap<object, { readonly served: object; readonly people: readonly string[]; readonly met: unknown }>();
  const node = <N extends { readonly id: string; readonly kind: string }>(message: N): N => {
    const held = made.get(message);
    // Served again once a seat a text may quote is met.
    const now = met();
    if (held && held.met === now && held.people.every(person)) return held.served as N;
    const fields = message as unknown as Record<string, unknown>;
    const kept: string[] = (people = []);
    const served = (message.kind === MESSAGE_KIND ? fieldsApart(fields, fields["authorKind"], fields["asker"]) : fieldsApart(fields, SEAT_HELD, undefined, persona(message.kind))) as unknown as N;
    people = undefined;
    // A record of another kind is told apart only once its seat is one the log names: kept only once it is.
    if (served !== message || message.kind === MESSAGE_KIND) made.set(message, { served, people: kept, met: now });
    return served;
  };
  const primitiveApart = (primitive: Primitive, lens: SeatLens): Primitive => {
    switch (primitive.op) {
      case "add-node":
      case "remove-node": {
        const served = node(primitive.node);
        return served === primitive.node ? primitive : { ...primitive, node: served };
      }
      case "patch-node": {
        const kind = lens.kindOf(primitive.id);
        if (kind !== undefined && kind !== MESSAGE_KIND && persona(kind)) {
          const before = fieldsApart(primitive.before, undefined, undefined, true);
          const after = fieldsApart(primitive.after, undefined, undefined, true);
          return before === primitive.before && after === primitive.after ? primitive : { ...primitive, before, after };
        }
        if (kind !== MESSAGE_KIND) {
          const before = fieldsApart(primitive.before, SEAT_HELD, undefined);
          const after = fieldsApart(primitive.after, SEAT_HELD, undefined);
          return before === primitive.before && after === primitive.after ? primitive : { ...primitive, before, after };
        }
        // Whose conversation it is, as the seat is served it now: its own asker is said as it is.
        const now = lens.present?.node(primitive.id) ?? lens.timeline?.present.getNode(primitive.id);
        const asker = now?.["asker"];
        const authorKind = now?.["authorKind"];
        const before = fieldsApart(primitive.before, authorKind, asker);
        const after = fieldsApart(primitive.after, authorKind, asker);
        return before === primitive.before && after === primitive.after ? primitive : { ...primitive, before, after };
      }
      default:
        return primitive;
    }
  };
  const primitives = (list: readonly Primitive[], lens: SeatLens): readonly Primitive[] => {
    let out: Primitive[] | undefined;
    list.forEach((one, at) => {
      const served = primitiveApart(one, lens);
      if (served !== one) (out ??= [...list])[at] = served;
    });
    return out ?? list;
  };
  // Served the past, who made each change too, as the present says it (`presentOp`): its own as they are, anybody else's and whom they acted for said apart.
  const past = keepsRemoved(principal);
  const ops = (list: readonly Operation[], lens: SeatLens): readonly Operation[] => {
    let out: Operation[] | undefined;
    list.forEach((op, at) => {
      const served = primitives(op.primitives, lens);
      const inverse = op.inverse ? primitives(op.inverse, lens) : undefined;
      let one = served !== op.primitives || inverse !== op.inverse ? { ...op, primitives: served, ...(inverse ? { inverse } : {}) } : op;
      const own = authoredBySeat(op.author, principal);
      if (past && !op.withheld) one = peopleApart(own ? one : { ...one, author: someone(op.author) }, { someone }, own, op.author);
      if (one !== op) (out ??= [...list])[at] = one;
    });
    return out ?? list;
  };
  return { node, primitives, ops };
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
 * touches a record it touched, or takes away or makes again a link it
 * made, and a suggestion it is or votes on stops or starts waiting; the
 * new ones are served, and nothing else.
 */
interface PresentHeld {
  readonly from: readonly Operation[];
  length: number;
  out: Operation[];
  readonly latest: Latest;
  /** Where each record id is touched in `from`: the ops to serve again when one is taken away or put back. */
  readonly at: Map<string, number[]>;
  /** Where each link is made in `from`: every op that made it is served again when a later one takes it away or makes it again. */
  readonly made: Map<string, number[]>;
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
    held = { from: ops, length: 0, out: [], latest: { fields: new Map(), adds: new Map() }, at: new Map(), made: new Map(), suggested: new Map(), waiting };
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
      } else {
        const link = edgeId(primitive.edge);
        let list = held.made.get(link);
        for (const was of list ?? []) again.add(was);
        if (primitive.op === "add-edge") {
          if (!list) held.made.set(link, (list = []));
          if (list.at(-1) !== at) list.push(at);
        }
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
  // A room's messages written by it as the seat is served them, before it is served the present (`talkApart`).
  // Each withheld op judged by the op as the store keeps it, one for one with the served log (`batchApart`).
  const kept = (id: string): Operation | undefined => (store.log as { get?(id: string): Operation | undefined }).get?.(id);
  const serve = (at: number): Operation => {
    const op = ops[at]!;
    const was = kept(op.id);
    return presentOnly(lens.talk ? lens.talk.ops([op], lens) : [op], lens, shifted(held!.latest, at), was ? [was] : undefined)[0]!;
  };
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

