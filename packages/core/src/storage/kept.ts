import { isArchived } from "../graph/archived.js";
import { personSeatOf } from "../graph/archived.js";
import type { Primitive } from "../graph/primitives.js";
import { isUnset, writesOf } from "../graph/primitives.js";
import { CREATED_AT, CREATED_BY, isMigration, lastOf, madeOf, makingIn, touchOf, TOUCHED_FIELDS, UPDATED_AT, UPDATED_BY, withTouches, type Touch, type Touched } from "../graph/touched.js";
import type { AnyGraphNode, GraphEdge } from "../graph/types.js";
import type { Operation } from "../ops/types.js";
import { actingAs } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import { applySplice } from "../text/splice.js";
import { compareKeys, decodeKey, decodeNumber, encodeKey, encodeNumber, prefixRange, type Bytes, type Key, type KeyRange } from "./key.js";
import { layout, type IndexName, INDEX_FORMATS, type LinkDirection } from "./layouts.js";
import { formatKey, HEAD_KEY, keptHead, type StoragePort, type Write } from "./port.js";

/**
 * WHAT THE STORE KEEPS IN THE PORT, op by op (docs/larger-apps.md, D2, D4,
 * section 2; Graview HQ feature:f-tracer-bullet-one-kind-at-a-million).
 *
 * An op becomes writes: the records it wrote, the log entry, the head, and
 * every index entry the op touches, in the key layouts core owns. This slice
 * keeps the records, the log, K, C, E (each with its count) and N (a kind's
 * live count and the seq of the last op that touched it); EP, F, T, R, X and V
 * keep their layouts and are not written yet. A group of ops is written in
 * one `batch` held to the head (D4), so a record, every index entry it
 * touches and the log entry commit together or not at all.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** The indexes this slice maintains, and so the formats it writes. */
export const KEPT_INDEXES: readonly IndexName[] = ["records", "log", "K", "C", "E", "N"];

/** A record as the port keeps it: its fields, its rank, and the seq of the last op that touched it. */
export interface KeptRecord {
  readonly node: AnyGraphNode;
  readonly rank: string;
  readonly seq: number;
}

/** Who made a record, kept once and never taken back (as the log's own index keeps it). */
export const makerKey = (id: string): Key => encodeKey(["meta", "maker", id]);
/** A record of the people kind bound to a seat (`$seat`): what `personBoundTo` reads. */
export const seatKey = (seat: string, id: string): Key => encodeKey(["meta", "seat", seat, id]);
export const seatRange = (seat: string): KeyRange => prefixRange(["meta", "seat", seat]);
export const EVERY_SEAT: KeyRange = prefixRange(["meta", "seat"]);
/** The next record rank and the next link rank, as `encodeNumber`. */
const RANK_KEY = encodeKey(["meta", "rank"]);
const LINK_KEY = encodeKey(["meta", "link"]);

/** A rank as a key part: a whole number in base 36, padded so the byte order is the number's. */
export const rankOf = (n: number): string => n.toString(36).padStart(11, "0");

export const text = (bytes: Bytes): string => decoder.decode(bytes);
export const bytesOf = (value: string): Bytes => encoder.encode(value);
export const json = (value: unknown): Bytes => encoder.encode(JSON.stringify(value));
export const parsed = <T>(bytes: Bytes): T => JSON.parse(decoder.decode(bytes)) as T;

export const encodeRecord = (record: KeptRecord): Bytes => json({ n: record.node, r: record.rank, s: record.seq });
export function decodeRecord(bytes: Bytes): KeptRecord {
  const { n, r, s } = parsed<{ n: AnyGraphNode; r: string; s: number }>(bytes);
  return { node: n, rank: r, seq: s };
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
/** A key as text, for a map: two hex digits a byte, so the text order is the byte order. */
export function hexOf(key: Key): string {
  let out = "";
  for (let i = 0; i < key.length; i++) out += HEX[key[i]!];
  return out;
}

/**
 * WRITES NOT YET COMMITTED, read through: a group's later ops read what its
 * earlier ops wrote (a count, a record, a link) before the batch commits.
 */
export class Pending {
  private readonly held = new Map<string, { readonly key: Key; readonly value: Bytes | null }>();
  /** How many keys were read from the port while this group was written. */
  read = 0;

  /** Whether a kind's field is one a record cannot do without: what the names index reads (`namingWrites`). Without it, no names are kept. */
  constructor(
    readonly port: StoragePort,
    readonly required?: (kind: string, field: string) => boolean,
  ) {}

  get(key: Key): Bytes | undefined {
    const held = this.held.get(hexOf(key));
    if (held) return held.value ?? undefined;
    this.read++;
    return this.port.get([key])[0];
  }

  put(key: Key, value: Bytes): void {
    this.held.set(hexOf(key), { key, value });
  }

  delete(key: Key): void {
    this.held.set(hexOf(key), { key, value: null });
  }

  /** Every entry in a range, as committed and as written since, in key order: for the few links of one record. */
  scan(range: KeyRange): [Key, Bytes][] {
    const found = new Map<string, [Key, Bytes]>();
    for (const [key, value] of this.port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })) {
      this.read++;
      found.set(hexOf(key), [key, value]);
    }
    for (const [hex, { key, value }] of this.held) {
      if (compareKeys(key, range.from) < 0 || compareKeys(key, range.to) >= 0) continue;
      if (value === null) found.delete(hex);
      else found.set(hex, [key, value]);
    }
    return [...found.values()].sort((a, b) => compareKeys(a[0], b[0]));
  }

  number(key: Key): number {
    const value = this.get(key);
    return value === undefined ? 0 : decodeNumber(value);
  }

  add(key: Key, by: number): void {
    const next = this.number(key) + by;
    if (next === 0) this.delete(key);
    else this.put(key, encodeNumber(next));
  }

  record(id: string): KeptRecord | undefined {
    const value = this.get(layout.records.entry(id));
    return value === undefined ? undefined : decodeRecord(value);
  }

  /** The writes, in key order: what one batch commits. */
  writes(): Write[] {
    return [...this.held.values()].sort((a, b) => compareKeys(a.key, b.key)).map(({ key, value }) => (value === null ? { delete: key } : { put: key, value }));
  }

  get size(): number {
    return this.held.size;
  }

  /** The keys this group writes, as the port will hold them: what an open window's ranges are matched against (D7). */
  keys(): readonly Key[] {
    return [...this.held.values()].map((one) => one.key);
  }
}

/** The person an op's author acts as: who `own` says made what it adds. */
const makerOf = (op: Operation): string | undefined => actingAs(op.author as Principal).id;

/**
 * WRITES ONE OP INTO A GROUP: the record each primitive wrote and every
 * index entry it touched. Records and links are folded as the graph folds
 * them: a record added takes the next rank, a patch keeps its place, a link
 * is kept at both its ends in link rank. Who made a record is kept the first
 * time it is added and never by an undo, as the log's own index keeps it.
 */
export function writeOp(pending: Pending, op: Operation): void {
  const seq = op.seq;
  const touchedKinds = new Set<string>();
  const touch = (id: string): void => {
    const record = pending.record(id);
    if (!record) return;
    touchedKinds.add(record.node.kind);
    if (record.seq !== seq) pending.put(layout.records.entry(id), encodeRecord({ ...record, seq }));
  };
  for (const primitive of op.primitives) writePrimitive(pending, op, primitive, touch, touchedKinds);
  stampOp(pending, op);
  for (const kind of touchedKinds) pending.put(layout.N.changed(kind), encodeNumber(seq));
  pending.put(layout.log.entry(seq), json(op));
  pending.put(HEAD_KEY, encodeNumber(seq + 1));
}

/**
 * WHEN AND BY WHOM, AS THE FOLD STAMPS THEM (`touched.ts`, `Graph.touch`):
 * each record the op wrote is touched by it, and one it adds is made by it,
 * unless an undo or a removal said otherwise; a migration touches nothing.
 */
function stampOp(pending: Pending, op: Operation): void {
  const ids = new Set([...op.primitives.flatMap(writesOf), ...(op.writes ?? [])]);
  if (ids.size === 0) return;
  if ((op as { readonly stamps?: false }).stamps === false) {
    for (const id of ids) stampAs(pending, id, {});
    return;
  }
  const making = makingIn(op);
  if (isMigration(op.author)) {
    for (const [id, made] of making) {
      const record = pending.record(id);
      if (made && record) stampAs(pending, id, { ...made, ...lastOf(record.node) });
    }
    return;
  }
  const touch = touchOf(op as Parameters<typeof touchOf>[0]);
  for (const id of ids) stamp(pending, id, touch, making.get(id));
}

function stamp(pending: Pending, id: string, touch: Touch, making: Touched | null | undefined): void {
  const record = pending.record(id);
  if (!record) return;
  const by = touch.by;
  const made: Touched = making === null ? { [CREATED_AT]: touch.at, ...(by !== undefined ? { [CREATED_BY]: by } : {}) } : (making ?? madeOf(record.node));
  stampAs(pending, id, { ...made, [UPDATED_AT]: touch.at, ...(by !== undefined ? { [UPDATED_BY]: by } : {}) });
}

function stampAs(pending: Pending, id: string, said: Touched): void {
  const record = pending.record(id);
  if (!record) return;
  const node = record.node as Record<string, unknown>;
  if (TOUCHED_FIELDS.every((key) => node[key] === (said as Record<string, unknown>)[key])) return;
  pending.put(layout.records.entry(id), encodeRecord({ ...record, node: withTouches(record.node, said) }));
}

/** A record's entries in K and C: where it is listed among its kind and among what its maker made. */
function listed(pending: Pending, record: KeptRecord, maker: string | undefined, listedNow: boolean): void {
  const { node, rank } = record;
  const at = (key: Key) => (listedNow ? pending.put(key, new Uint8Array(0)) : pending.delete(key));
  at(layout.K.entry(node.kind, rank, node.id));
  if (maker !== undefined) {
    at(layout.C.entry(maker, node.kind, rank, node.id));
    pending.add(layout.C.count(maker, node.kind), listedNow ? 1 : -1);
  }
  pending.add(layout.N.kind(node.kind), listedNow ? 1 : -1);
}

const makerKept = (pending: Pending, id: string): string | undefined => {
  const value = pending.get(makerKey(id));
  return value === undefined ? undefined : text(value);
};

/** A live record is listed in K, C and N; an archived one is kept and found by id, and listed in none (FR-173). */
const live = (node: AnyGraphNode): boolean => !isArchived(node);

function writePrimitive(pending: Pending, op: Operation, primitive: Primitive, touch: (id: string) => void, touchedKinds: Set<string>): void {
  const seq = op.seq;
  switch (primitive.op) {
    case "add-node": {
      const node = primitive.node;
      const rankAt = pending.number(RANK_KEY);
      pending.put(RANK_KEY, encodeNumber(rankAt + 1));
      const record: KeptRecord = { node, rank: rankOf(rankAt), seq };
      pending.put(layout.records.entry(node.id), encodeRecord(record));
      if (pending.get(makerKey(node.id)) === undefined && op.undoes === undefined) {
        const maker = makerOf(op);
        if (maker !== undefined) pending.put(makerKey(node.id), bytesOf(maker));
      }
      if (live(node)) listed(pending, record, makerKept(pending, node.id), true);
      bind(pending, undefined, node);
      if (pending.get(goneKey(node.id)) !== undefined) pending.delete(goneKey(node.id));
      namingWrites(pending, undefined, node);
      touchedKinds.add(node.kind);
      return;
    }
    case "remove-node": {
      const record = pending.record(primitive.node.id);
      if (!record) return;
      // Its links go with it, at both ends.
      for (const [key, value] of pending.scan(layout.E.ofRecord(record.node.id))) unlinkAt(pending, key, value, touch);
      if (live(record.node)) listed(pending, record, makerKept(pending, record.node.id), false);
      bind(pending, record.node, undefined);
      pending.delete(layout.records.entry(record.node.id));
      pending.put(goneKey(record.node.id), bytesOf(record.node.kind));
      namingWrites(pending, record.node, undefined);
      touchedKinds.add(record.node.kind);
      return;
    }
    case "patch-node":
    case "splice-text": {
      const record = pending.record(primitive.id);
      if (!record) return;
      const node = { ...record.node } as Record<string, unknown>;
      if (primitive.op === "patch-node") {
        for (const [field, value] of Object.entries(primitive.after)) {
          if (isUnset(value)) delete node[field];
          else node[field] = value;
        }
      } else {
        node[primitive.field] = applySplice(String(node[primitive.field] ?? ""), primitive);
      }
      const next: KeptRecord = { ...record, node: node as AnyGraphNode, seq };
      pending.put(layout.records.entry(record.node.id), encodeRecord(next));
      const was = live(record.node);
      const is = live(next.node);
      const maker = makerKept(pending, record.node.id);
      if (next.node.kind !== record.node.kind) {
        // A record whose kind changed is listed under its new kind, and no longer under its old one.
        if (was) listed(pending, record, maker, false);
        if (is) listed(pending, next, maker, true);
        touchedKinds.add(next.node.kind);
      } else if (was !== is) listed(pending, next, maker, is);
      bind(pending, record.node, next.node);
      namingWrites(pending, record.node, next.node);
      touchedKinds.add(record.node.kind);
      return;
    }
    case "add-edge": {
      const edge = primitive.edge;
      // One link of a kind between two records: the same link again is nothing new (the memory store's `keep-edge`).
      for (const [, value] of pending.scan(layout.E.of(edge.from, edge.kind, "out"))) if (parsed<GraphEdge>(value).to === edge.to) return;
      const linkAt = pending.number(LINK_KEY);
      pending.put(LINK_KEY, encodeNumber(linkAt + 1));
      const linkRank = rankOf(linkAt);
      const value = json(edge);
      pending.put(layout.E.entry(edge.from, edge.kind, "out", linkRank, edge.to), value);
      pending.put(layout.E.entry(edge.to, edge.kind, "in", linkRank, edge.from), value);
      pending.add(layout.E.count(edge.from, edge.kind, "out"), 1);
      pending.add(layout.E.count(edge.to, edge.kind, "in"), 1);
      touch(edge.from);
      touch(edge.to);
      return;
    }
    case "remove-edge": {
      const edge = primitive.edge;
      for (const [key, value] of pending.scan(layout.E.of(edge.from, edge.kind, "out"))) {
        if (parsed<GraphEdge>(value).to === edge.to) unlinkAt(pending, key, value, touch);
      }
      return;
    }
  }
}

/** Takes one link out at both its ends, found from one end's entry. */
function unlinkAt(pending: Pending, key: Key, value: Bytes, touch: (id: string) => void): void {
  const edge = parsed<GraphEdge>(value);
  const linkRank = decodeKey(key)[4] as string;
  pending.delete(layout.E.entry(edge.from, edge.kind, "out", linkRank, edge.to));
  pending.delete(layout.E.entry(edge.to, edge.kind, "in", linkRank, edge.from));
  pending.add(layout.E.count(edge.from, edge.kind, "out"), -1);
  pending.add(layout.E.count(edge.to, edge.kind, "in"), -1);
  touch(edge.from);
  touch(edge.to);
}

/** A record of the people kind bound to a seat, kept by seat so `personBoundTo` is one read. */
function bind(pending: Pending, before: AnyGraphNode | undefined, after: AnyGraphNode | undefined): void {
  const was = before ? personSeatOf(before) : undefined;
  const is = after ? personSeatOf(after) : undefined;
  if (was === is) return;
  if (was !== undefined) pending.delete(seatKey(was, before!.id));
  if (is !== undefined) pending.put(seatKey(is, after!.id), new Uint8Array(0));
}

/*
 * THE RECORDS A FIELD THEY CANNOT DO WITHOUT NAMES. A seat is not served a
 * record whose required field names a record the seat may not see (the
 * memory store's seat lens withholds it whole), so it is not counted
 * either: a count that held it would tell the seat it is there. Two keys
 * keep what a count must leave out, without reading the kind:
 *
 *   ["meta", "val", string, id]    each string a record's required fields hold (values, items, keys)
 *   ["meta", "names", kind, id]    a live record whose required fields name records there now: { n: ids, m: maker }
 *
 * The first finds, when a record is added or taken out, the records whose
 * fields name its id, so their entry in the second is written again.
 */
/** The kind a record was, kept once it is taken out: an id a field still names is judged as a record of that kind, as the memory store judges it from its log. */
export const goneKey = (id: string): Key => encodeKey(["meta", "gone", id]);
export const valKey = (value: string, id: string): Key => encodeKey(["meta", "val", value, id]);
export const valRange = (value: string): KeyRange => prefixRange(["meta", "val", value]);
export const namesKey = (kind: string, id: string): Key => encodeKey(["meta", "names", kind, id]);
export const namesRange = (kind: string): KeyRange => prefixRange(["meta", "names", kind]);

/** A record's entry among the records that name others: who it names, and who made it. */
export interface Naming {
  readonly n: readonly string[];
  readonly m?: string;
}

/** Every string a record's required fields hold, as the seat lens reads them (`namesUnseen`): values, items and keys, never the id, the kind or the four stamps. */
function requiredStrings(pending: Pending, node: AnyGraphNode | undefined): Set<string> {
  const out = new Set<string>();
  if (!node || !pending.required) return out;
  const walk = (value: unknown): void => {
    if (typeof value === "string") out.add(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value !== null && typeof value === "object")
      for (const key in value) {
        if (!Object.hasOwn(value, key)) continue;
        out.add(key);
        walk((value as Record<string, unknown>)[key]);
      }
  };
  for (const field in node) {
    if (!Object.hasOwn(node, field) || field === "id" || field === "kind" || TOUCHED_FIELDS.includes(field)) continue;
    if (pending.required(node.kind, field)) walk((node as Record<string, unknown>)[field]);
  }
  return out;
}

/** A record's entry among those that name others, written again: under its kind now, and no longer under the kind it was. */
function renamed(pending: Pending, id: string, wasKind: string | undefined): void {
  const record = pending.record(id);
  if (wasKind !== undefined && wasKind !== record?.node.kind) pending.delete(namesKey(wasKind, id));
  if (!record) return;
  const names = record && !isArchived(record.node) ? [...requiredStrings(pending, record.node)].filter((one) => pending.get(layout.records.entry(one)) !== undefined || pending.get(goneKey(one)) !== undefined) : [];
  if (names.length === 0) {
    if (pending.get(namesKey(record.node.kind, id)) !== undefined) pending.delete(namesKey(record.node.kind, id));
    return;
  }
  const maker = makerKept(pending, id);
  pending.put(namesKey(record.node.kind, id), json({ n: names.sort(), ...(maker !== undefined ? { m: maker } : {}) }));
}

/** What a record's write changes of the names: its strings, its own entry, and, where it was added or taken out, the entries of the records that name it. */
function namingWrites(pending: Pending, before: AnyGraphNode | undefined, after: AnyGraphNode | undefined): void {
  if (!pending.required) return;
  const id = (after ?? before)!.id;
  const was = requiredStrings(pending, before);
  const is = requiredStrings(pending, after);
  for (const one of was) if (!is.has(one)) pending.delete(valKey(one, id));
  for (const one of is) if (!was.has(one)) pending.put(valKey(one, id), new Uint8Array(0));
  renamed(pending, id, before?.kind);
  if ((before === undefined) !== (after === undefined))
    for (const [key] of pending.scan(valRange(id))) {
      const other = decodeKey(key)[3] as string;
      if (other !== id) renamed(pending, other, undefined);
    }
}

/** The formats this slice writes, once, with the first group. */
export function formatWrites(pending: Pending): void {
  for (const index of KEPT_INDEXES) if (pending.get(formatKey(index)) === undefined) pending.put(formatKey(index), encodeNumber(INDEX_FORMATS[index]));
}

export { keptHead };
export type { LinkDirection };
