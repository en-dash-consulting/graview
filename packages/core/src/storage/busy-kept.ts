import { isUnset } from "../graph/primitives.js";
import { edgeId } from "../graph/types.js";
import { keptBy, type BusyMark, type BusyMarks } from "../ops/kept-busy.js";
import type { Operation } from "../ops/types.js";
import { decodeKey, encodeKey, prefixRange, type Key, type KeyRange } from "./key.js";
import { linksOf, type Pending } from "./kept.js";
import type { StoragePort } from "./port.js";

/*
 * WHAT A PORT KEEPS AS BUSY (`BusyMark`): each record a connection kept as
 * Busy, under its id, written with the op that kept it so — what of it is
 * kept so, the op's seq, and the record as it read once that op was
 * written — or from the checkpoint the port was filled from. A trim leaves
 * it; it is read whole, as the memory store reads its log's (`busyMarksIn`).
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A record kept as Busy, by its id. */
export const busyKey = (id: string): Key => encodeKey(["meta", "busy", id]);
export const EVERY_BUSY: KeyRange = prefixRange(["meta", "busy"]);

/** The later of a record's marks, with what either keeps, as `busyMarksIn` merges them. */
function merged(was: BusyMark | undefined, next: BusyMark): BusyMark {
  if (!was || was.through <= next.through) {
    if (!was) return next;
    const fields = [...new Set([...was.fields, ...next.fields])];
    const edges = [...new Set([...(was.edges ?? []), ...(next.edges ?? [])])];
    return { ...next, fields, ...(edges.length > 0 ? { edges } : {}) };
  }
  return was;
}

/** A mark kept, as written. */
export function keepBusyMark(pending: Pending, mark: BusyMark): void {
  const value = pending.get(busyKey(mark.id));
  const was = value === undefined ? undefined : (JSON.parse(dec.decode(value)) as BusyMark);
  pending.put(busyKey(mark.id), enc.encode(JSON.stringify(merged(was, mark))));
}

/** An op written that keeps a record as Busy (`keptBy`): each record it keeps so as it reads now that the op is written, over whatever it kept before. Nothing for any other op. */
export function keepForKeptBusy(pending: Pending, op: Operation): void {
  for (const kept of keptBy(op)) {
    const value = pending.get(busyKey(kept.id));
    const was = value === undefined ? undefined : (JSON.parse(dec.decode(value)) as BusyMark);
    const fields = [...new Set([...(was?.fields ?? []), ...kept.fields])];
    const edges = [...new Set([...(was?.edges ?? []), ...kept.edges])];
    const node = pending.record(kept.id)?.node as Record<string, unknown> | undefined;
    const values: Record<string, unknown> = {};
    for (const field of fields) if (node && Object.hasOwn(node, field) && !isUnset(node[field])) values[field] = node[field];
    const links = edges.length > 0 ? linksOf(pending, kept.id).filter((link) => link.direction === "out" && edges.includes(link.relation)).map((link) => edgeId({ kind: link.relation, from: kept.id, to: link.other })) : [];
    const mark: BusyMark = { id: kept.id, fields, ...(edges.length > 0 ? { edges, links } : {}), through: Math.max(op.seq, was?.through ?? op.seq), values };
    pending.put(busyKey(kept.id), enc.encode(JSON.stringify(mark)));
  }
}

/** Every record a port keeps as Busy, by id. */
export function busyMarksKept(port: StoragePort): BusyMarks {
  const out = new Map<string, BusyMark>();
  for (const [key, value] of port.scan({ ...EVERY_BUSY, limit: Number.MAX_SAFE_INTEGER })) out.set(decodeKey(key)[2] as string, JSON.parse(dec.decode(value)) as BusyMark);
  return out;
}
