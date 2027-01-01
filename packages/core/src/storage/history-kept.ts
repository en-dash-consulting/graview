import { edgeId, type AnyGraphNode, type GraphEdge } from "../graph/types.js";
import { TOUCHED_FIELDS } from "../graph/touched.js";
import type { Operation } from "../ops/types.js";
import { decodeKey, decodeNumber, encodeKey, encodeNumber, type Key } from "./key.js";
import { layout } from "./layouts.js";
import type { Pending, Wrote } from "./kept.js";
import type { StoragePort, Write } from "./port.js";

/*
 * WHAT THE PORT KEEPS OF THE LOG'S MOMENTS (Graview HQ
 * feature:f-port-log-page-for-a-seat; `layout.H`). A change is judged for
 * a seat where it stood (`serveAlong`): the records it touched as they were
 * just before it, their links then, and which of them any version since has
 * pointed at a record the seat may not see. The memory store reads all of
 * that back from the head; the port keeps it as each op lands, so a page of
 * the log at any depth reads a few keys a record, never the log between it
 * and the head.
 *
 * Each op, before its primitives are written:
 *
 *   - its seq under its id (`H.op`), so an undo's change is read by key;
 *   - each record a primitive of it adds, takes out, writes or splices, as
 *     it stood just before the op, once (`H.moment`): its fields and who
 *     wrote them, or nothing where it was not there;
 *   - each string shaped as an id that its primitives say in a record's
 *     fields, with this seq, the last to say it (`H.named`): not its own
 *     id, its kind or a field's name, which the port never takes to name a
 *     record; and the seq, where it splices a record's text (`H.spliced`);
 *   - for a record it takes out, when and by whom the removal says it was
 *     made and touched (`H.removed`), which the memory store's walk back
 *     puts on the record before it;
 *
 * and as each link is made or broken, at both its ends, the link and
 * whether it stood before the op (`H.link`), the first time this op
 * touches it.
 *
 * The moments are whole from the seq `HISTORY_FROM` holds: the first op a
 * port wrote with them, 0 for a port that has always kept them. Whether
 * they are whole up to the head is read from the trail the last op kept
 * (`historyWholeAt`), never from a mark each op moves: a mark is written
 * only where that trail is forgotten (`forgetStep` called up to the head,
 * which no trim does).
 */

/** The first seq from which the port keeps every moment of the log (`layout.H`): written by the first op that keeps them. */
export const HISTORY_FROM: Key = encodeKey(["meta", "history-from"]);

/**
 * A head the moments were whole at, where no trail says so (`historyWholeAt`): written where the last op's trail is forgotten
 * (`forgetStep` called up to the head, which no trim does). 0.4.15 moved it on with every op; this version reads what it left and moves it no more.
 */
export const HISTORY_AT: Key = encodeKey(["meta", "history-at"]);

/**
 * The head from which the order a fingerprint reads (`layout.Z`) is whole: written where it is made whole, and whole at the head
 * while every op since kept it, which the moments say (`snapshotOrderWholeAt`). 0.4.15 moved it on with every op.
 */
export const SNAPSHOT_ORDER_AT: Key = encodeKey(["meta", "z-at"]);

/** Where the moments stand at `head`: the seq they are whole from, or undefined where they are not whole up to it. */
export function historyWholeAt(get: (keys: readonly Key[]) => readonly (Uint8Array | undefined)[], head: number): number | undefined {
  // The last op's trail, written with its moments by every op that keeps them: an op a build that keeps none wrote leaves none.
  const [from, trail] = get(head > 0 ? [HISTORY_FROM, layout.H.trail(head - 1)] : [HISTORY_FROM]);
  if (from === undefined) return undefined;
  if (trail !== undefined) return decodeNumber(from);
  // No trail: a trim took it out and said so, or 0.4.15 moved the mark on with the op.
  const [at] = get([HISTORY_AT]);
  return at !== undefined && decodeNumber(at) === head ? decodeNumber(from) : undefined;
}

/** The keys `snapshotOrderWholeAt` reads at `head`, in one read of the port: the order's mark, where the moments begin, the last op's trail and the moments' mark. */
export const snapshotOrderKeys = (head: number): readonly Key[] => [SNAPSHOT_ORDER_AT, HISTORY_FROM, head > 0 ? layout.H.trail(head - 1) : HISTORY_FROM, HISTORY_AT];

/**
 * Whether the order a fingerprint reads is whole at `head`, from what `snapshotOrderKeys` read: made whole at `head`, or from a seq every
 * op since kept it, which the moments being whole from at or before it says (each op that keeps moments keeps the order too, from
 * 0.4.15 on, the first to keep either).
 */
export function snapshotOrderWholeIn(head: number, [ordered, from, trail, at]: readonly (Uint8Array | undefined)[]): boolean {
  if (ordered === undefined) return false;
  const made = decodeNumber(ordered);
  if (made === head) return true;
  if (made > head || from === undefined) return false;
  const whole = (head > 0 && trail !== undefined) || (at !== undefined && decodeNumber(at) === head);
  return whole && decodeNumber(from) <= made;
}

/** Whether the order a fingerprint reads is whole at `head` (`snapshotOrderWholeIn`), in one read of the port. */
export function snapshotOrderWholeAt(get: (keys: readonly Key[]) => readonly (Uint8Array | undefined)[], head: number): boolean {
  return snapshotOrderWholeIn(head, get(snapshotOrderKeys(head)));
}

/**
 * What an op changed of one record, enough to take it back: each of its primitives on the record, in order, said as its
 * inverse needs it (an addition alone; a removal with the record it took out; a patch's values before it; a splice
 * whole, which keeps the text it removed), and who had written each field it touched before it (`0`: nobody).
 * So a moment costs what the op changed, never the record's size, and the record as it stood is rebuilt back from now.
 */
export interface KeptMoment {
  readonly p: readonly KeptChange[];
  readonly w?: Readonly<Record<string, Wrote[string] | 0>>;
  /** Who had written the record before the op, whole: kept where the op made or took out the record. */
  readonly W?: Wrote;
}
export type KeptChange = readonly ["a"] | readonly ["r", AnyGraphNode] | readonly ["p", Readonly<Record<string, unknown>>] | readonly ["s", string, number, string, string];

/** What each op kept of its moments under keys that do not hold its seq, and every record and link end it kept them for: what a trim takes out with it (`layout.H.trail`). */
interface KeptTrail {
  readonly seq: number;
  readonly ids: Set<string>;
  /** Each record and string it said, once: keyed by both as JSON, so a pair is kept once however often the op says it. */
  readonly named: Map<string, readonly [string, string]>;
  readonly spliced: Set<string>;
  readonly op: string;
}
const trails = new WeakMap<Pending, KeptTrail>();
const trailOf = (pending: Pending, seq: number, op = ""): KeptTrail => {
  let trail = trails.get(pending);
  if (!trail || trail.seq !== seq) trails.set(pending, (trail = { seq, ids: new Set(), named: new Map(), spliced: new Set(), op }));
  return trail;
};

/** Whether a string can name a record: the port keeps no other (`idShaped`, `kept.ts`). */
const idShaped = (value: string): boolean => value.length >= 1 && value.length <= 200 && /^[^\s\p{Cc}]+$/u.test(value);

/**
 * Every string shaped as an id a value holds, as a value and as a key, at any depth: what `namesUnseen` asks the seat's sight of.
 * Another string with a kind's place before a colon is kept as "": a port filled from a checkpoint that kept no record of what was taken out judges one by the kind it begins with (`unplaced`).
 */
export function namedStrings(value: unknown, into: Set<string>): Set<string> {
  if (typeof value === "string") {
    if (idShaped(value)) into.add(value);
    else if (value.indexOf(":") > 0) into.add("");
  } else if (Array.isArray(value)) for (const one of value) namedStrings(one, into);
  else if (value !== null && typeof value === "object")
    for (const key in value) {
      if (!Object.hasOwn(value, key)) continue;
      if (idShaped(key)) into.add(key);
      else if (key.indexOf(":") > 0) into.add("");
      namedStrings((value as Record<string, unknown>)[key], into);
    }
  return into;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const json = (value: unknown): Uint8Array => encoder.encode(JSON.stringify(value));

/**
 * The head a group's moments are known whole at, unread: the head the store's own last commit left, where it kept them for every op
 * it wrote (`historyKnownWhole`), then the seq after each op the group writes. A group's batch is held to the head it read, so what is
 * known holds wherever the batch commits: a change another writer made in between moves the head, and the batch is refused.
 */
const knownWhole = new WeakMap<Pending, number>();

/** Says the moments are whole at `head` for the group `pending` writes: the store wrote the op before it, and kept them. */
export function historyKnownWhole(pending: Pending, head: number): void {
  knownWhole.set(pending, head);
}

/** The head the moments are whole at once `pending` commits, where the group knows it: what the store hands the next group it writes. */
export function historyWholeAfter(pending: Pending): number | undefined {
  return knownWhole.get(pending);
}

/** Where the port's moments began, where they begin now, and why: said to the host when a port that kept them begins them again (`PortStoreOptions.onHistoryReset`). */
export interface HistoryReset {
  /** Where the moments were whole from before: null where the port did not say. */
  readonly fromSeq: number | null;
  /** The seq they are whole from now: the first change written since a build that keeps no moments wrote the head. */
  readonly toSeq: number;
  readonly reason: "not-whole-at-head" | (string & {});
}
const resets = new WeakMap<Pending, HistoryReset>();

/** The moments a group's writes began again, where they did and still do: none where the writes were put back since (`Pending.try`). */
export function historyResetOf(pending: Pending): HistoryReset | undefined {
  const reset = resets.get(pending);
  if (!reset) return undefined;
  const from = pending.get(HISTORY_FROM);
  return from !== undefined && decodeNumber(from) === reset.toSeq ? reset : undefined;
}

/** What an op's primitives keep of the moment before it: written before the primitives are. */
export function keepMoments(pending: Pending, op: Operation): void {
  const seq = op.seq;
  // Not whole up to this op, where a change was written without them: they begin again here. The trail this op keeps says they are whole past it, and
  // the fingerprint's order with them (`snapshotOrderWholeAt`), so no mark is moved, and nothing is read where the store knows it.
  if (knownWhole.get(pending) !== seq && historyWholeAt((keys) => pending.getMany(keys), seq) === undefined) {
    // Moments kept before, not whole at the head: begun again from here, which the port store tells its host (`onHistoryReset`).
    const [from] = pending.getMany([HISTORY_FROM]);
    if (from !== undefined) resets.set(pending, { fromSeq: decodeNumber(from), toSeq: seq, reason: "not-whole-at-head" });
    pending.put(HISTORY_FROM, encodeNumber(seq));
  }
  knownWhole.set(pending, seq + 1);
  pending.put(layout.H.op(op.id), encodeNumber(seq));
  // A trail of its own, whatever an op written at this seq and refused before it left.
  const trail: KeptTrail = { seq, ids: new Set(), named: new Map(), spliced: new Set(), op: op.id };
  trails.set(pending, trail);
  // What a version of a record says, but its own id, its kind and its fields' names, which the port never takes to name a record (`requiredStrings`).
  const named = (id: string, value: object) => {
    const said = new Set<string>();
    for (const [field, one] of Object.entries(value)) if (field !== "id" && field !== "kind") namedStrings(one, said);
    said.delete(id);
    for (const one of said) {
      pending.put(layout.H.named(id, one), encodeNumber(seq));
      trail.named.set(JSON.stringify([id, one]), [id, one]);
    }
  };
  // Each record's changes in this op, and who wrote what they touch before it: the writers as the record held them before its first change here.
  const moments = new Map<string, { readonly p: KeptChange[]; readonly w: Record<string, Wrote[string] | 0>; readonly before: Wrote | undefined; there: AnyGraphNode | undefined; whole: boolean }>();
  const momentOf = (id: string) => {
    let moment = moments.get(id);
    if (!moment) {
      const record = pending.record(id);
      moments.set(id, (moment = { p: [], w: {}, before: record?.wrote, there: record?.node, whole: false }));
    }
    return moment;
  };
  const wroteBefore = (moment: { readonly w: Record<string, Wrote[string] | 0>; readonly before: Wrote | undefined }, field: string) => {
    if (!(field in moment.w)) moment.w[field] = moment.before?.[field] ?? 0;
  };
  for (const primitive of op.primitives) {
    const id = primitive.op === "add-node" || primitive.op === "remove-node" ? primitive.node.id : primitive.op === "patch-node" || primitive.op === "splice-text" ? primitive.id : undefined;
    if (id === undefined) continue;
    trail.ids.add(id);
    const moment = momentOf(id);
    switch (primitive.op) {
      // A record made or taken out keeps who wrote it whole before the op (`W`), which its taking back puts back as it was; each is taken back to what stood before it, as the port held it.
      case "add-node":
        moment.p.push(moment.there ? ["r", moment.there] : ["a"]);
        moment.there = primitive.node;
        moment.whole = true;
        named(id, primitive.node);
        break;
      case "remove-node": {
        moment.p.push(moment.there ? ["r", moment.there] : ["a"]);
        moment.there = undefined;
        moment.whole = true;
        named(id, primitive.node);
        const node = primitive.node as Record<string, unknown>;
        if (pending.get(layout.H.removed(id, seq)) === undefined) pending.put(layout.H.removed(id, seq), json(Object.fromEntries(TOUCHED_FIELDS.filter((field) => node[field] !== undefined).map((field) => [field, node[field]]))));
        break;
      }
      case "patch-node":
        moment.p.push(["p", primitive.before]);
        for (const field of Object.keys(primitive.after)) wroteBefore(moment, field);
        named(id, primitive.before);
        named(id, primitive.after);
        break;
      case "splice-text":
        moment.p.push(["s", primitive.field, primitive.at, primitive.removed, primitive.inserted]);
        wroteBefore(moment, primitive.field);
        pending.put(layout.H.spliced(id), encodeNumber(seq));
        trail.spliced.add(id);
        break;
    }
  }
  for (const [id, moment] of moments) {
    const kept = json((moment.whole ? { p: moment.p, W: moment.before ?? {} } : { p: moment.p, ...(Object.keys(moment.w).length > 0 ? { w: moment.w } : {}) }) satisfies KeptMoment);
    pending.put(layout.H.moment(id, seq), kept);
    // A record taken out keeps no count: made again, its count begins again.
    if (!moment.there) {
      pending.delete(layout.H.since(id));
      continue;
    }
    // Now and then the whole record as it stood, once its changes since the last copy hold as many bytes as it does, or COPY_EVERY of them: a record is rebuilt from the nearest copy, and copies cost no more than the changes did.
    const before = pending.record(id);
    // A record that was not there before has nothing to copy: its count begins with the first change after.
    if (!before) continue;
    const record = pending.get(layout.records.entry(id));
    const held = pending.get(layout.H.since(id));
    const since = held === undefined ? { c: 0, b: 0 } : (JSON.parse(decoder.decode(held)) as { c: number; b: number });
    const now = { c: since.c + 1, b: since.b + kept.length };
    if (record !== undefined && (now.b >= record.length || now.c >= COPY_EVERY)) {
      pending.put(layout.H.copy(id, seq), json({ n: before.node, ...(before.wrote ? { w: before.wrote } : {}) }));
      pending.put(layout.H.since(id), json({ c: 0, b: 0 }));
    } else pending.put(layout.H.since(id), json(now));
  }
}

/** The most changes a record's moments hold between two copies of it: what rebuilding it as it stood reads at most. */
export const COPY_EVERY = 1_024;

/** A whole record as a copy keeps it: as it stood just before the op whose seq it is kept under. */
export interface KeptCopy {
  readonly n: AnyGraphNode;
  readonly w?: Wrote;
}

/** What op `seq` kept of its moments, written once its primitives are: what a trim reads to take them out with it. */
export function keepTrail(pending: Pending, seq: number): void {
  const trail = trails.get(pending);
  if (!trail || trail.seq !== seq) return;
  trails.delete(pending);
  pending.put(layout.H.trail(seq), json({ i: [...trail.ids], n: [...trail.named.values()], s: [...trail.spliced], q: trail.op }));
}

/** Where taking out the moments of the trimmed ops stopped inside one op's trail: its seq, and how many of its parts are out. */
const FORGETTING_KEY: Key = encodeKey(["meta", "history-forgetting"]);

/**
 * ONE STEP OF TAKING OUT THE MOMENTS OF THE CHANGES BEHIND THE HORIZON (`below`, where the log begins once trimmed):
 * at most `most` parts of their trails, oldest first, in one batch held to the head: what each change kept under its
 * seq, its links' moments at every end, its id, and what it last said or spliced where no change since said it again.
 * An op that touched more records than a step takes goes on in the next, from where the port's meta says it stopped.
 * Past values do not outlive the log; nothing in front of the horizon reads a row behind it, so the steps may follow
 * the trim's. Answers whether every change behind `below` is forgotten.
 */
export function forgetStep(port: StoragePort, head: number, below: number, most: number): boolean {
  const writes: Write[] = [];
  const said: Key[] = [];
  const kept = port.get([FORGETTING_KEY])[0];
  let resume = kept === undefined ? undefined : (JSON.parse(decoder.decode(kept)) as { readonly seq: number; readonly at: number });
  let parts = 0;
  let more = false;
  for (const [key, value] of port.scan({ ...layout.H.trailsBetween(0, below), limit: Math.max(1, most) })) {
    if (parts >= most) {
      more = true;
      break;
    }
    const seq = decodeKey(key)[1] as number;
    const trail = JSON.parse(decoder.decode(value)) as { readonly i: readonly string[]; readonly n: readonly (readonly [string, string])[]; readonly s: readonly string[]; readonly q: string };
    const all = [...trail.i.map((id) => ["i", id] as const), ...trail.n.map(([id, one]) => ["n", id, one] as const), ...trail.s.map((id) => ["s", id] as const)];
    let at = resume?.seq === seq ? resume.at : 0;
    resume = undefined;
    for (; at < all.length && parts < most; at++, parts++) {
      const part = all[at]!;
      if (part[0] === "i") writes.push({ delete: layout.H.moment(part[1], seq) }, { delete: layout.H.copy(part[1], seq) }, { delete: layout.H.removed(part[1], seq) }, { deleteRange: layout.H.linksAt(part[1], seq) });
      else said.push(part[0] === "n" ? layout.H.named(part[1], part[2]) : layout.H.spliced(part[1]));
    }
    if (at < all.length) {
      writes.push({ put: FORGETTING_KEY, value: json({ seq, at }) });
      more = true;
      break;
    }
    writes.push({ delete: layout.H.op(trail.q) }, { delete: key }, { delete: FORGETTING_KEY });
    // A guard for a caller that forgets up to the head itself: the last op's trail is what says the moments are whole at the head, so
    // taken out, the mark says it in its place. `trimLog` never asks for it, since a trim keeps the last gesture in front of its horizon.
    if (seq === head - 1) {
      const whole = historyWholeAt((keys) => port.get(keys), head) !== undefined;
      if (whole) writes.push({ put: HISTORY_AT, value: encodeNumber(head) });
    }
    parts++;
  }
  // Only where it was last said or spliced behind the horizon: a later change that said it again keeps its own.
  const last = said.length > 0 ? port.get(said) : [];
  for (const [at, value] of last.entries()) if (value !== undefined && decodeNumber(value) < below) writes.push({ delete: said[at]! });
  if (writes.length > 0) port.batch(writes, { head });
  return !more && [...port.scan({ ...layout.H.trailsBetween(0, below), limit: 1 })].length === 0;
}

/** A link made or broken by op `seq`, at both its ends: whether it stood before the op, the first time the op touches it. */
export function keepLinkMoment(pending: Pending, seq: number, edge: GraphEdge, stood: boolean): void {
  const at = edgeId(edge);
  // Its place among the op's link changes, which the walk back meets last first.
  const held = linkPlaces.get(pending);
  const place = held?.seq === seq ? held.place + 1 : 1;
  linkPlaces.set(pending, { seq, place });
  const trail = trailOf(pending, seq);
  for (const end of new Set([edge.from, edge.to])) {
    trail.ids.add(end);
    const key = layout.H.link(end, seq, at);
    if (pending.get(key) === undefined) pending.put(key, json({ e: edge, b: stood ? 1 : 0, i: place }));
  }
}
const linkPlaces = new WeakMap<Pending, { readonly seq: number; readonly place: number }>();

/** A record put in the order a fingerprint reads the graph (`layout.Z`), or taken out of it. */
export function keepRecordOrder(pending: Pending, id: string, there: boolean): void {
  if (there) pending.put(layout.Z.record(id), new Uint8Array(0));
  else pending.delete(layout.Z.record(id));
}

/** A link put in the order a fingerprint reads the graph (`layout.Z`), or taken out of it. */
export function keepLinkOrder(pending: Pending, edge: GraphEdge, there: boolean): void {
  if (there) pending.put(layout.Z.link(edgeId(edge)), json(edge));
  else pending.delete(layout.Z.link(edgeId(edge)));
}
