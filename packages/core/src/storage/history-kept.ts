import { edgeId, type AnyGraphNode, type GraphEdge } from "../graph/types.js";
import { TOUCHED_FIELDS } from "../graph/touched.js";
import type { Operation } from "../ops/types.js";
import { decodeNumber, encodeKey, encodeNumber, type Key } from "./key.js";
import { layout } from "./layouts.js";
import type { Pending, Wrote } from "./kept.js";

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
 * port wrote with them, 0 for a port that has always kept them.
 */

/** The first seq from which the port keeps every moment of the log (`layout.H`): written by the first op that keeps them. */
export const HISTORY_FROM: Key = encodeKey(["meta", "history-from"]);

/**
 * The head the moments are whole at: each op that keeps them moves it on. An op that finds it behind the head, a change a build
 * that keeps no moments wrote, begins the moments again from itself (`HISTORY_FROM`), since none before it can be judged on them.
 */
export const HISTORY_AT: Key = encodeKey(["meta", "history-at"]);

/** The head the order a fingerprint reads (`layout.Z`) is whole at: written where it is whole, moved on by each op that keeps it. */
export const SNAPSHOT_ORDER_AT: Key = encodeKey(["meta", "z-at"]);

/** A record as it stood just before an op: absent `n` where it was not there. */
export interface KeptMoment {
  readonly n?: AnyGraphNode;
  readonly w?: Wrote;
}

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

const json = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

/** What an op's primitives keep of the moment before it: written before the primitives are. */
export function keepMoments(pending: Pending, op: Operation): void {
  const seq = op.seq;
  const at = pending.get(HISTORY_AT);
  if (pending.get(HISTORY_FROM) === undefined || at === undefined || decodeNumber(at) !== seq) pending.put(HISTORY_FROM, encodeNumber(seq));
  pending.put(HISTORY_AT, encodeNumber(seq + 1));
  // The fingerprint's order, kept whole only while every op since it was whole kept it: else it is built again (`stepSnapshotOrder`).
  const ordered = pending.get(SNAPSHOT_ORDER_AT);
  if (ordered !== undefined && decodeNumber(ordered) === seq) pending.put(SNAPSHOT_ORDER_AT, encodeNumber(seq + 1));
  else if (ordered !== undefined) pending.delete(SNAPSHOT_ORDER_AT);
  pending.put(layout.H.op(op.id), encodeNumber(seq));
  const held = new Set<string>();
  // What a version of a record says, but its own id, its kind and its fields' names, which the port never takes to name a record (`requiredStrings`).
  const named = (id: string, value: object) => {
    const said = new Set<string>();
    for (const [field, one] of Object.entries(value)) if (field !== "id" && field !== "kind") namedStrings(one, said);
    said.delete(id);
    for (const one of said) pending.put(layout.H.named(id, one), encodeNumber(seq));
  };
  for (const primitive of op.primitives) {
    const id = primitive.op === "add-node" || primitive.op === "remove-node" ? primitive.node.id : primitive.op === "patch-node" || primitive.op === "splice-text" ? primitive.id : undefined;
    if (id === undefined) continue;
    if (!held.has(id)) {
      held.add(id);
      const record = pending.record(id);
      pending.put(layout.H.moment(id, seq), json(record ? ({ n: record.node, ...(record.wrote ? { w: record.wrote } : {}) } satisfies KeptMoment) : {}));
    }
    switch (primitive.op) {
      case "add-node":
        named(id, primitive.node);
        break;
      case "remove-node": {
        named(id, primitive.node);
        const node = primitive.node as Record<string, unknown>;
        if (pending.get(layout.H.removed(id, seq)) === undefined) pending.put(layout.H.removed(id, seq), json(Object.fromEntries(TOUCHED_FIELDS.filter((field) => node[field] !== undefined).map((field) => [field, node[field]]))));
        break;
      }
      case "patch-node":
        named(id, primitive.before);
        named(id, primitive.after);
        break;
      case "splice-text":
        pending.put(layout.H.spliced(id), encodeNumber(seq));
        break;
    }
  }
}

/** A link made or broken by op `seq`, at both its ends: whether it stood before the op, the first time the op touches it. */
export function keepLinkMoment(pending: Pending, seq: number, edge: GraphEdge, stood: boolean): void {
  const at = edgeId(edge);
  // Its place among the op's link changes, which the walk back meets last first.
  const held = linkPlaces.get(pending);
  const place = held?.seq === seq ? held.place + 1 : 1;
  linkPlaces.set(pending, { seq, place });
  for (const end of new Set([edge.from, edge.to])) {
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
