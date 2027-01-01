import { isArchived } from "../graph/archived.js";
import { personSeatOf } from "../graph/archived.js";
import type { Primitive } from "../graph/primitives.js";
import { isUnset, writesOf } from "../graph/primitives.js";
import { CREATED_AT, CREATED_BY, isMigration, isTouchedField, lastOf, madeOf, makingIn, touchOf, TOUCHED_FIELDS, untouched, UPDATED_AT, UPDATED_BY, withTouches, type Touch, type Touched } from "../graph/touched.js";
import type { AnyGraphNode, GraphEdge } from "../graph/types.js";
import type { Operation } from "../ops/types.js";
import { actingAs, makerIdOf } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import { applySplice } from "../text/splice.js";
import { bare, seatsOfOp, seatWords } from "../ops/ids-in-text.js";
import { compareKeys, decodeKey, decodeNumber, encodeKey, encodeNumber, prefixRange, type Bytes, type Key, type KeyRange } from "./key.js";
import { indexedPart, scopedOf } from "./field-index.js";
import { layout, type IndexName, INDEX_FORMATS, type LinkDirection } from "./layouts.js";
import { keepForSuggestions } from "./suggestions-kept.js";
import { keepLinkMoment, keepLinkOrder, keepMoments, keepRecordOrder, keepTrail, SNAPSHOT_ORDER_AT } from "./history-kept.js";
import { keepForKeptDeclines } from "./declines-kept.js";
import { keepForKeptBusy } from "./busy-kept.js";
import { formatKey, HEAD_KEY, keptHead, type StoragePort, type Write } from "./port.js";

/**
 * WHAT THE STORE KEEPS IN THE PORT, op by op (docs/larger-apps.md, D2, D4,
 * section 2; Graview HQ feature:f-tracer-bullet-one-kind-at-a-million).
 *
 * An op becomes writes: the records it wrote, the log entry, the head, and
 * every index entry the op touches, in the key layouts core owns. This slice
 * keeps the records, the log, K, C, E (each with its count, and at a people
 * kind's records in the order of their far ends), T (the words each record
 * is found by), F (the fields a `where`
 * sight leads with, with a count per value) and N (a kind's live count, the
 * seq of the last op that touched it, and from format 2 the app's totals:
 * its records, the bytes its records and links take, and its log's bytes,
 * which its limits are judged by); EP, R, X and V keep their
 * layouts and are not written yet. A group of ops is written in
 * one `batch` held to the head (D4), so a record, every index entry it
 * touches and the log entry commit together or not at all.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Where the steps of an index's build into `format` (this version's, by default) stopped: the last key they read. Named by the format, so what a build into another left behind is never resumed. */
export const rebuildCursorKey = (index: IndexName, format: number = INDEX_FORMATS[index]): Key => encodeKey(["meta", "rebuilt", index, format]);

/** How many entries the steps of an index have read so far. */
export const rebuildReadKey = (index: IndexName, format: number = INDEX_FORMATS[index]): Key => encodeKey(["meta", "rebuilt-read", index, format]);
/** What a part built in steps is being built under, where what it holds turns on the declaration (T, `KeptShape.wordsSaid`): steps begun under another are begun again. */
export const rebuildUnderKey = (index: IndexName, format: number = INDEX_FORMATS[index]): Key => encodeKey(["meta", "rebuilt-under", index, format]);

/** The indexes this slice maintains, and so the formats it writes. */
export const KEPT_INDEXES: readonly IndexName[] = ["records", "log", "K", "C", "E", "F", "T", "S", "N"];

/** A record as the port keeps it: its fields, its rank, the seq of the last op that touched it, and who wrote its fields. */
export interface KeptRecord {
  readonly node: AnyGraphNode;
  readonly rank: string;
  readonly seq: number;
  readonly wrote?: Wrote;
}

/**
 * WHO WROTE EACH OF A RECORD'S FIELDS, as the memory store's log says it
 * (`writersOf`, FR-55): a seat is served its own words, so a field it wrote
 * naming a record it may not see is not judged as another's would be. Each
 * field the last `WRITES_KEPT` ops that wrote it, oldest first, by op id and
 * the seat that wrote it (the person, for an agent acting for one; none for
 * the system), so an undo is said as the words of whoever wrote the value
 * before the op it takes back. `c` where older ones were let go. A field
 * nobody wrote as a seat has none, so an app seeded by the system keeps
 * nothing more.
 */
export type Wrote = Readonly<Record<string, { readonly e: readonly (readonly [op: string, by: string | null])[]; readonly c?: 1 }>>;

/** How many of the ops that wrote one field a record keeps. */
const WRITES_KEPT = 4;

/** Each seat the log names, by each word a text may quote it by, and a record of the app's people by what follows its kind: the id that word says (`seatWords`), kept once. */
export const namedKey = (said: string, person?: boolean): Key => encodeKey(["meta", "named", said, person ? "p" : ""]);
export const EVERY_NAMED: KeyRange = prefixRange(["meta", "named"]);
/** Kept where `namedKey` holds every seat the port's changes and records name, from its first. */
export const NAMED_KEPT: Key = encodeKey(["meta", "named-kept"]);
/** A seat, or a record of the people by what follows its kind, kept under each word a text may quote it by. */
export function keepNamed(pending: Pending, id: unknown, as: unknown = id, person?: boolean): void {
  for (const [said, one] of seatWords(id, as)) if (pending.get(namedKey(said, person)) === undefined) pending.put(namedKey(said, person), bytesOf(one));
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
/** Whom a seat was bound to before the checkpoint a port was filled from, where no record it held binds it (`Epoch.bound`), until a record binds it again. */
export const boundBeforeKey = (seat: string): Key => encodeKey(["meta", "bound-before", seat]);
/** Where the port keeps a batch an asker named (`PortGestureOptions.batch`): who made it, and the seqs of its ops; taken out with them when the log is trimmed past them. */
export const namedBatchKey = (batch: string): Key => encodeKey(["meta", "batch", batch]);
/** Where the batch one seat's name landed in is kept (`PortStore.namedBatch`): under the name and the seat. */
export const seatBatchKey = (name: string, seat: string): Key => encodeKey(["meta", "seat-batch", seat, name]);
/** Who wrote the fields of a record taken out, kept until it is added again (`KeptRecord.wrote`). */
export const wroteGoneKey = (id: string): Key => encodeKey(["meta", "wrote", id]);

/** A rank as a key part: a whole number in base 36, padded so the byte order is the number's. */
export const rankOf = (n: number): string => n.toString(36).padStart(11, "0");

export const text = (bytes: Bytes): string => decoder.decode(bytes);
export const bytesOf = (value: string): Bytes => encoder.encode(value);
export const json = (value: unknown): Bytes => encoder.encode(JSON.stringify(value));
export const parsed = <T>(bytes: Bytes): T => JSON.parse(decoder.decode(bytes)) as T;

/** The bytes a record takes as the app's limits count it: what was written to it as JSON, not when or by whom it was last touched (`@graview/core/limits`). */
export const recordBytes = (node: AnyGraphNode): number => json(untouched(node)).length;

/** The app's totals as N keeps them (format 2), under one key: its records, the bytes its records and links take, and its log's bytes. */
export interface Totals {
  readonly records: number;
  readonly bytes: number;
  readonly logBytes: number;
}

/** The totals an encoded value holds, or none where nothing was kept. */
export function decodeTotals(value: Bytes | undefined): Totals {
  if (value === undefined) return { records: 0, bytes: 0, logBytes: 0 };
  const view = new DataView(value.buffer, value.byteOffset, value.byteLength);
  return { records: view.getFloat64(0), bytes: view.getFloat64(8), logBytes: view.getFloat64(16) };
}

/** The totals as the group has written them so far. */
export const totalsIn = (pending: Pending): Totals => decodeTotals(pending.get(layout.N.totals()));

/** The totals as N keeps them, under one key (format 2). */
export function encodeTotals(totals: Totals): Bytes {
  const value = new Uint8Array(24);
  const view = new DataView(value.buffer);
  view.setFloat64(0, totals.records);
  view.setFloat64(8, totals.bytes);
  view.setFloat64(16, totals.logBytes);
  return value;
}

function moveTotals(pending: Pending, records: number, bytes: number, logBytes: number): void {
  if (records === 0 && bytes === 0 && logBytes === 0) return;
  const was = totalsIn(pending);
  pending.put(layout.N.totals(), encodeTotals({ records: was.records + records, bytes: was.bytes + bytes, logBytes: was.logBytes + logBytes }));
}

export const encodeRecord = (record: KeptRecord): Bytes => json({ n: record.node, r: record.rank, s: record.seq, ...(record.wrote ? { w: record.wrote } : {}) });
export function decodeRecord(bytes: Bytes): KeptRecord {
  const { n, r, s, w } = parsed<{ n: AnyGraphNode; r: string; s: number; w?: Wrote }>(bytes);
  return { node: n, rank: r, seq: s, ...(w ? { wrote: w } : {}) };
}

/** Who wrote the value a field holds now, as `writersOf` says it at the head; none where nobody this port knows of did. */
export function writerNow(record: KeptRecord, field: string): string | undefined {
  return record.wrote?.[field]?.e.at(-1)?.[1] ?? undefined;
}

/** Who wrote the value a field held before every op `since` names: what a checkpoint at the first of them keeps (`Epoch.writers`); none where the port let that go. */
export function writerBefore(record: KeptRecord, field: string, since: ReadonlySet<string>): string | undefined {
  const written = record.wrote?.[field];
  if (!written) return undefined;
  const before = written.e.filter(([op]) => !since.has(op));
  // Every op it keeps is one of them: who wrote before is one it let go, or nobody.
  return before.length === 0 ? undefined : (before.at(-1)![1] ?? undefined);
}

/** Who wrote the fields after `op` wrote `fields`: its seat, or, for an undo, whoever wrote each before the op it takes back. */
function wroteBy(wrote: Wrote | undefined, op: Operation, fields: readonly string[]): Wrote | undefined {
  const author = op.undoes === undefined ? (actingAs(op.author as Principal).id ?? null) : undefined;
  // An undo of a change to the app's declaration (`migration:v<n>:<k>`, `undoPortMigration`): the change's own writes of a field, which made a record again under a renamed kind, are passed over for whoever wrote it before the change.
  const change = op.undoes === undefined ? undefined : /^(migration:v\d+):\d+$/.exec(op.undoes)?.[1];
  const ofChange = (one: string): boolean => change !== undefined && one.startsWith(`${change}:`) && !one.startsWith(`${change}:undo:`);
  let next: Record<string, { e: (readonly [string, string | null])[]; c?: 1 }> | undefined;
  for (const field of fields) {
    if (isTouchedField(field)) continue;
    const held = wrote?.[field];
    let by = author;
    if (by === undefined) {
      const at = held ? held.e.findIndex(([one]) => one === op.undoes) : -1;
      // The op it takes back wrote the field: whoever wrote it before; one that did not (a removal) left it as it was.
      by = at > 0 ? held!.e[at - 1]![1] : at === 0 || held?.c ? null : (held?.e.at(-1)?.[1] ?? null);
      if (at === -1 && held && held.e.length > 0 && ofChange(held.e.at(-1)![0])) {
        let before = held.e.length;
        while (before > 0 && ofChange(held.e[before - 1]![0])) before--;
        by = before > 0 ? held.e[before - 1]![1] : null;
      }
    }
    // Nobody wrote it as a seat, and nobody before: nothing to keep.
    if (!held && by === null) continue;
    next ??= { ...(wrote as Record<string, { e: (readonly [string, string | null])[]; c?: 1 }>) };
    const e = [...(held?.e ?? []), [op.id, by] as const];
    next[field] = { e: e.slice(-WRITES_KEPT), ...(held?.c || e.length > WRITES_KEPT ? { c: 1 as const } : {}) };
  }
  return next ?? wrote;
}


/** A key as text, for a map: one character a byte, so the text order is the byte order. */
export function hexOf(key: Key): string {
  let out = "";
  for (let at = 0; at < key.length; at += 4096) out += String.fromCharCode.apply(null, key.subarray(at, at + 4096) as unknown as number[]);
  return out;
}

/**
 * WHAT THE DECLARATION SAYS OF EACH KIND, as the kept indexes read it:
 * which fields a record cannot do without, the choices a field is held to,
 * which kinds are the people, and which ids a kept string cannot name.
 */
export interface KeptShape {
  /** Whether a kind's field is one a record cannot do without (the seat lens withholds a record whose such field names what the seat may not see). */
  readonly required: (kind: string, field: string) => boolean;
  /** The choices a kind's field is held to, where it is a choice (or a list of them). */
  readonly choices: (kind: string, field: string) => ReadonlySet<string> | undefined;
  /** Whether a kind stands for the people: its records keep their links in the order of their far ends. */
  readonly people: (kind: string) => boolean;
  /** The fields of a kind F keeps (`indexedFields`): those a `where` sight leads with. */
  readonly indexed: (kind: string) => readonly string[];
  /** The relations some kind holds a field unique within: a link of one writes that field's entries by scope again (`scopedField`). */
  readonly scopes: ReadonlySet<string>;
  /** The kinds whose required fields may hold this id among the strings the names index does not keep (`"*"`: any kind); undefined for an id a kept string alone can name. */
  readonly unkeptBy: (id: string) => readonly string[] | undefined;
  /**
   * The words a record is found by, as T keeps them (`wordsOfRecord`): each
   * text's field and each of its folded words. Read from how the record
   * reads, which its kind's declaration says; not part of `said`.
   */
  readonly words?: (node: AnyGraphNode) => readonly (readonly [field: string, term: string])[];
  /** What those words turn on, as one text, kept with T (`WORDS_KEY`): a T written under another is built again. */
  readonly wordsSaid?: string;
  /** All of the above as one text, kept with the port (`SHAPE_KEY`): a port is read only under the declaration it was written under. */
  readonly said: string;
}

/**
 * WHETHER A STRING CAN BE A RECORD'S ID: 1–200 characters, none a space or a
 * control character, as an act asks for one (`define-mutation.ts`) and as
 * every id core mints is. A record whose id is not (an import's, say) is
 * kept as one no kept string names (`unkeptKey`), and a count of a kind that
 * may hold it judges each record instead.
 */
export const idShaped = (value: string): boolean => value.length >= 1 && value.length <= 200 && /^[^\s\p{Cc}]+$/u.test(value);

/**
 * WRITES NOT YET COMMITTED, read through: a group's later ops read what its
 * earlier ops wrote (a count, a record, a link) before the batch commits.
 */
/** How many bytes a key's first two parts take, where both are strings (`encodeKey`'s tag, then the escaped run and its end); undefined otherwise. */
function twoStrings(key: Key): number | undefined {
  let i = 0;
  for (let part = 0; part < 2; part++) {
    if (key[i] !== 0x20) return undefined;
    i++;
    for (;;) {
      if (i >= key.length) return undefined;
      if (key[i] === 0x00) {
        if (key[i + 1] === 0xff) {
          i += 2;
          continue;
        }
        i++;
        break;
      }
      i++;
    }
  }
  return i;
}

/** The held keys a key's first two parts gather, where both are strings: what a scan of one record's links or one value's entries reads, not every write of the group. */
function bucketOf(key: Key): string | undefined {
  const length = twoStrings(key);
  return length === undefined ? undefined : hexOf(key.subarray(0, length));
}

export class Pending {
  private readonly held = new Map<string, { readonly key: Key; readonly value: Bytes | null }>();
  private readonly buckets = new Map<string, Set<string>>();
  /** While a change is tried (`try`): what each key it wrote held before, oldest first, and how many records were fresh. */
  private trying?: { readonly was: { readonly hex: string; readonly key: Key; readonly held: { readonly key: Key; readonly value: Bytes | null } | undefined }[]; readonly fresh: number; readonly undo: (() => void)[] };
  /** Whether the port keeps the app's totals (N in format 2): read once, the first time an op is written. */
  private totalsKept?: boolean;
  /** How many keys were read from the port while this group was written. */
  read = 0;

  /** What the declaration says of each kind: what the names index and the far-end order read. Without it, neither is kept. */
  constructor(
    readonly port: StoragePort,
    readonly shape?: KeptShape,
  ) {}

  /**
   * What the group read of the port by key, as committed: a group's batch is held to the head it read, so what it read
   * stands until it commits, and a key read again (a record its op's moments, its primitives and its stamps each read)
   * is read once. What the group writes is read from `held` before it.
   */
  private readonly committed = new Map<string, Bytes | undefined>();

  get(key: Key): Bytes | undefined {
    const hex = hexOf(key);
    const held = this.held.get(hex);
    if (held) return held.value ?? undefined;
    if (this.committed.has(hex)) return this.committed.get(hex);
    this.read++;
    const value = this.port.get([key])[0];
    this.committed.set(hex, value);
    return value;
  }

  /** The value at each key, as committed and as written since, in the order asked: what the group has not written, in one read of the port. */
  getMany(keys: readonly Key[]): (Bytes | undefined)[] {
    const found: (Bytes | undefined)[] = [];
    const unread: number[] = [];
    const hexes = keys.map(hexOf);
    keys.forEach((_, at) => {
      const hex = hexes[at]!;
      const held = this.held.get(hex);
      if (held) found[at] = held.value ?? undefined;
      else if (this.committed.has(hex)) found[at] = this.committed.get(hex);
      else unread.push(at);
    });
    if (unread.length > 0) {
      this.read++;
      const read = this.port.get(unread.map((at) => keys[at]!));
      unread.forEach((at, index) => {
        found[at] = read[index];
        this.committed.set(hexes[at]!, read[index]);
      });
    }
    return Array.from({ length: keys.length }, (_, at) => found[at]);
  }

  put(key: Key, value: Bytes): void {
    this.hold(key, value);
  }

  delete(key: Key): void {
    this.hold(key, null);
  }

  /** Whether the port keeps the app's totals in N, which a port written in N's format 1 does not. */
  get keepsTotals(): boolean {
    if (this.totalsKept === undefined) {
      const format = this.get(formatKey("N"));
      this.totalsKept = format !== undefined && decodeNumber(format) >= 2;
    }
    return this.totalsKept;
  }

  /**
   * A CHANGE WRITTEN ON TRIAL: what `write` writes is kept, unless `judge`
   * throws, when every key it wrote holds again what it held before and the
   * error goes on up. One at a time.
   */
  try<T>(write: () => void, judge: () => T): T {
    this.trying = { was: [], fresh: this.fresh.size, undo: [] };
    try {
      write();
      return judge();
    } catch (error) {
      const { was, fresh, undo } = this.trying;
      for (let at = undo.length - 1; at >= 0; at--) undo[at]!();
      for (let at = was.length - 1; at >= 0; at--) {
        const { hex, key, held } = was[at]!;
        if (held) this.held.set(hex, held);
        else {
          this.held.delete(hex);
          const bucket = bucketOf(key);
          if (bucket !== undefined) this.buckets.get(bucket)?.delete(hex);
        }
      }
      if (this.fresh.size > fresh) for (const id of [...this.fresh].slice(fresh)) this.fresh.delete(id);
      throw error;
    } finally {
      this.trying = undefined;
    }
  }

  /** What else a change written on trial changed beside its keys (what the group keeps of it in memory): put back with them where it is refused. Nothing outside a trial. */
  putBackWith(undo: () => void): void {
    this.trying?.undo.push(undo);
  }

  private hold(key: Key, value: Bytes | null): void {
    const hex = hexOf(key);
    this.trying?.was.push({ hex, key, held: this.held.get(hex) });
    if (!this.held.has(hex)) {
      const bucket = bucketOf(key);
      if (bucket !== undefined) {
        let keys = this.buckets.get(bucket);
        if (!keys) this.buckets.set(bucket, (keys = new Set()));
        keys.add(hex);
      }
    }
    this.held.set(hex, { key, value });
  }

  /** The held entries a range may hold: its bucket's, where the range lies inside one, else every one. */
  private heldIn(range: KeyRange): Iterable<string> {
    const bucket = bucketOf(range.from);
    if (bucket !== undefined) {
      const length = bucket.length;
      const to = range.to;
      // A range whose two ends share the bucket's bytes holds no key outside it.
      if (to.length >= length && hexOf(to.subarray(0, length)) === bucket) return this.buckets.get(bucket) ?? [];
    }
    return this.held.keys();
  }

  /**
   * Records added in this group where none stood and no link was kept at:
   * nothing committed is keyed by one (its links, or a link to it by its
   * rank) that this group did not take back already, so a scan of what is
   * keyed by one reads only what the group holds.
   */
  readonly fresh = new Set<string>();

  /** Every entry in a range, as committed and as written since, in key order: for the few links of one record. `held` alone where nothing committed can lie in it. */
  scan(range: KeyRange, held = false): [Key, Bytes][] {
    const found = new Map<string, [Key, Bytes]>();
    if (!held)
      for (const [key, value] of this.port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })) {
        this.read++;
        found.set(hexOf(key), [key, value]);
      }
    for (const hex of this.heldIn(range)) {
      const { key, value } = this.held.get(hex)!;
      if (compareKeys(key, range.from) < 0 || compareKeys(key, range.to) >= 0) continue;
      if (value === null) found.delete(hex);
      else found.set(hex, [key, value]);
    }
    return [...found.values()].sort((a, b) => compareKeys(a[0], b[0]));
  }

  /** The first `limit` entries of a range, as committed and as written since, in key order: one page read, never the whole range. */
  scanSome(range: KeyRange, limit: number): [Key, Bytes][] {
    const found = new Map<string, [Key, Bytes]>();
    const taken = new Set<string>();
    for (const hex of this.heldIn(range)) {
      const { key, value } = this.held.get(hex)!;
      if (compareKeys(key, range.from) < 0 || compareKeys(key, range.to) >= 0) continue;
      taken.add(hex);
      if (value !== null) found.set(hex, [key, value]);
    }
    // Read past the entries this group took back, so `limit` of what stands are read.
    for (const [key, value] of this.port.scan({ ...range, limit: limit + taken.size })) {
      this.read++;
      const hex = hexOf(key);
      if (!taken.has(hex)) found.set(hex, [key, value]);
    }
    return [...found.values()].sort((a, b) => compareKeys(a[0], b[0])).slice(0, limit);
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

  /** Records as read, by the bytes they were read from: a record a group touches is read many times and decoded once (none is changed in place). */
  private readonly decoded = new WeakMap<Bytes, KeptRecord>();

  record(id: string): KeptRecord | undefined {
    const value = this.get(layout.records.entry(id));
    if (value === undefined) return undefined;
    let record = this.decoded.get(value);
    if (!record) this.decoded.set(value, (record = decodeRecord(value)));
    return record;
  }

  /**
   * WHERE E'S FAR ENDS ARE BEING BUILT AGAIN (`FORMAT_PATHS.E[4]`, taken by
   * `stepIndexRebuild`), what this group read of it before it read any far
   * end: E's format, where the steps stopped and how many entries they had
   * read. A step moves no head, so a group whose batch is held to the head it
   * read may still commit after a step it read before, and a step deletes
   * and writes a record's far ends and counts whole, which a group's counts,
   * worked out from what it read before, would undo. Its batch writes all
   * three back as it read them (`writes`), so a step it did not see is undone
   * in where the steps stopped, the last one's format included, and its
   * records are built again from what the group left. Read once, before the
   * first far end; nothing where E keeps them in this version's format
   * already, and nothing for a step's own group (`stepping`).
   */
  private farEndsRead?: { readonly format: Bytes | undefined; readonly cursor: Bytes | undefined; readonly read: Bytes | undefined } | null;

  /** Called before a group reads or writes a far end (`layout.E.far` and its counts). */
  readingFarEnds(): void {
    if (this.farEndsRead !== undefined) return;
    const [format, cursor, read] = this.port.get([formatKey("E"), rebuildCursorKey("E"), rebuildReadKey("E")]);
    this.read++;
    this.farEndsRead = format !== undefined && decodeNumber(format) < INDEX_FORMATS.E ? { format, cursor, read } : null;
  }

  /** A step's own group: it is what builds the far ends again, so it writes back nothing of where the steps stood. */
  stepping(): this {
    this.farEndsRead = null;
    return this;
  }

  /** The writes, in key order: what one batch commits; then, where the far ends are being built again, E's format and where the steps stood as this group read them, unless it wrote them itself. */
  writes(): Write[] {
    const writes = [...this.held.values()].sort((a, b) => compareKeys(a.key, b.key)).map(({ key, value }): Write => (value === null ? { delete: key } : { put: key, value }));
    const read = this.farEndsRead;
    if (read && writes.length > 0)
      for (const [key, value] of [
        [formatKey("E"), read.format],
        [rebuildCursorKey("E"), read.cursor],
        [rebuildReadKey("E"), read.read],
      ] as const)
        if (!this.held.has(hexOf(key))) writes.push(value === undefined ? { delete: key } : { put: key, value });
    return writes;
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
const makerOf = (op: Operation): string | undefined => makerIdOf(op.author);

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
  keepMoments(pending, op);
  for (const primitive of op.primitives) writePrimitive(pending, op, primitive, touch, touchedKinds);
  keepTrail(pending, seq);
  stampOp(pending, op);
  for (const kind of touchedKinds) pending.put(layout.N.changed(kind), encodeNumber(seq));
  if (op.enabledModules !== undefined) pending.put(MODULES_KEY, json(op.enabledModules));
  keepForSuggestions(pending, op);
  keepForKeptDeclines(pending, op);
  keepForKeptBusy(pending, op);
  for (const id of seatsOfOp(op)) keepNamed(pending, id);
  if (seq === 0) pending.put(NAMED_KEPT, new Uint8Array(0));
  const logged = json(op);
  if (pending.keepsTotals) moveTotals(pending, 0, 0, logged.length);
  pending.put(layout.log.entry(seq), logged);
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

/** A record's entries in K and C: where it is listed among its kind and among what its maker made; one set aside apart from the live ones, and not counted. */
function listed(pending: Pending, record: KeptRecord, maker: string | undefined, listedNow: boolean): void {
  const { node, rank } = record;
  const at = (key: Key) => (listedNow ? pending.put(key, new Uint8Array(0)) : pending.delete(key));
  if (!live(node)) {
    at(layout.K.aside(node.kind, rank, node.id));
    if (maker !== undefined) at(layout.C.aside(maker, node.kind, rank, node.id));
    return;
  }
  at(layout.K.entry(node.kind, rank, node.id));
  if (maker !== undefined) {
    at(layout.C.entry(maker, node.kind, rank, node.id));
    pending.add(layout.C.count(maker, node.kind), listedNow ? 1 : -1);
  }
  pending.add(layout.N.kind(node.kind), listedNow ? 1 : -1);
}

export const makerKept = (pending: Pending, id: string): string | undefined => {
  const value = pending.get(makerKey(id));
  return value === undefined ? undefined : text(value);
};

/** A live record is listed in K, C and N; an archived one is kept and found by id, and listed in none of them (FR-173), only apart from them (`K.aside`, `C.aside`, `F.aside`). */
const live = (node: AnyGraphNode): boolean => !isArchived(node);

function writePrimitive(pending: Pending, op: Operation, primitive: Primitive, touch: (id: string) => void, touchedKinds: Set<string>): void {
  const seq = op.seq;
  switch (primitive.op) {
    case "add-node": {
      const node = primitive.node;
      const was = pending.record(node.id);
      const makerWas = was ? makerKept(pending, node.id) : undefined;
      // The links already kept at it, where none stood: a link may be written before the record at either end (an import's or a sync's order).
      const arriving = was ? undefined : linksOf(pending, node.id);
      if (arriving?.length === 0) pending.fresh.add(node.id);
      // A people kind's record where none stood keeps no far end yet: whatever a record of its id left behind goes.
      // No step builds the far ends of a record that is not there, so what it left is taken out unfenced.
      if (!was && pending.shape?.people(node.kind)) dropFarEnds(pending, node.id, false), keepNamed(pending, bare(node.id), node.id, true);
      if (pending.keepsTotals) moveTotals(pending, was ? 0 : 1, recordBytes(node) - (was ? recordBytes(was.node) : 0), 0);
      const rankAt = pending.number(RANK_KEY);
      pending.put(RANK_KEY, encodeNumber(rankAt + 1));
      // Who wrote its fields before it was taken out, where it was: the memory store's log keeps them by id.
      const gone = was ? undefined : pending.get(wroteGoneKey(node.id));
      if (gone !== undefined) pending.delete(wroteGoneKey(node.id));
      const wrote = wroteBy(was?.wrote ?? (gone === undefined ? undefined : parsed<Wrote>(gone)), op, Object.keys(node).filter((field) => field !== "id" && field !== "kind"));
      const record: KeptRecord = { node, rank: rankOf(rankAt), seq, ...(wrote ? { wrote } : {}) };
      pending.put(layout.records.entry(node.id), encodeRecord(record));
      if (pending.get(makerKey(node.id)) === undefined && op.undoes === undefined) {
        const maker = makerOf(op);
        if (maker !== undefined) pending.put(makerKey(node.id), bytesOf(maker));
      }
      listed(pending, record, makerKept(pending, node.id), true);
      bind(pending, undefined, node);
      keepRecordOrder(pending, node.id, true);
      if (pending.get(goneKey(node.id)) !== undefined) pending.delete(goneKey(node.id));
      if (pending.get(lastGoneKey(node.id)) !== undefined) pending.delete(lastGoneKey(node.id));
      const unkept = pending.shape?.unkeptBy(node.id);
      if (unkept && pending.get(unkeptKey(node.id)) === undefined) pending.put(unkeptKey(node.id), json(unkept));
      namingWrites(pending, was?.node, node);
      fieldWrites(pending, was, record);
      wordWrites(pending, was, record);
      refar(pending, was, record, makerWas, makerKept(pending, node.id), arriving);
      touchedKinds.add(node.kind);
      return;
    }
    case "remove-node": {
      const record = pending.record(primitive.node.id);
      // A removal of a record that is not there (an import's, a sync's) still says what the id was: judged from then on as a record of that kind taken out, never as a string that names none.
      if (!record) {
        if (pending.get(goneKey(primitive.node.id)) === undefined) pending.put(goneKey(primitive.node.id), bytesOf(primitive.node.kind));
        if (pending.get(lastGoneKey(primitive.node.id)) === undefined) pending.put(lastGoneKey(primitive.node.id), json({ s: seq, n: primitive.node } satisfies LastGone));
        return;
      }
      // Its links go with it, at both ends.
      // Each link once: a link to itself is kept at it twice, out and in.
      const unlinked = new Set<string>();
      for (const [key, value] of pending.scan(layout.E.ofRecord(record.node.id))) {
        const edge = parsed<GraphEdge>(value);
        const one = JSON.stringify([edge.kind, edge.from, edge.to, decodeKey(key)[4]]);
        if (unlinked.has(one)) continue;
        unlinked.add(one);
        // A link the op took out with its record alone, not by a remove-edge: the walk back brings the record back without it, so it is kept as not standing before.
        unlinkAt(pending, key, value, touch, seq, false);
      }
      // A people kind's record keeps nothing by its far ends once it is gone, whatever a port kept of them before they were built again (E in format 4).
      if (pending.shape?.people(record.node.kind)) dropFarEnds(pending, record.node.id);
      listed(pending, record, makerKept(pending, record.node.id), false);
      if (pending.keepsTotals) moveTotals(pending, -1, -recordBytes(record.node), 0);
      bind(pending, record.node, undefined);
      pending.delete(layout.records.entry(record.node.id));
      keepRecordOrder(pending, record.node.id, false);
      if (record.wrote) pending.put(wroteGoneKey(record.node.id), json(record.wrote));
      pending.put(goneKey(record.node.id), bytesOf(record.node.kind));
      pending.put(lastGoneKey(record.node.id), json({ s: seq, n: record.node } satisfies LastGone));
      namingWrites(pending, record.node, undefined);
      fieldWrites(pending, record, undefined);
      wordWrites(pending, record, undefined);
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
      const fields = primitive.op === "patch-node" ? Object.keys(primitive.after).filter((field) => !isUnset(primitive.after[field])) : [primitive.field];
      const wrote = wroteBy(record.wrote, op, fields);
      const next: KeptRecord = { ...record, node: node as AnyGraphNode, seq, ...(wrote ? { wrote } : {}) };
      pending.put(layout.records.entry(record.node.id), encodeRecord(next));
      if (pending.keepsTotals) moveTotals(pending, 0, recordBytes(next.node) - recordBytes(record.node), 0);
      const was = live(record.node);
      const is = live(next.node);
      const maker = makerKept(pending, record.node.id);
      if (next.node.kind !== record.node.kind) {
        // A record whose kind changed is listed under its new kind, and no longer under its old one.
        listed(pending, record, maker, false);
        listed(pending, next, maker, true);
        touchedKinds.add(next.node.kind);
      } else if (was !== is) {
        // Set aside or brought back: listed apart, or among the live ones, in the same rank.
        listed(pending, record, maker, false);
        listed(pending, next, maker, true);
      }
      bind(pending, record.node, next.node);
      namingWrites(pending, record.node, next.node);
      fieldWrites(pending, record, next);
      wordWrites(pending, record, next);
      refar(pending, record, next, maker, maker);
      touchedKinds.add(record.node.kind);
      return;
    }
    case "add-edge": {
      const edge = primitive.edge;
      // One link of a kind between two records: the same link again is nothing new (the memory store's `keep-edge`).
      for (const [, value] of pending.scan(layout.E.of(edge.from, edge.kind, "out"), pending.fresh.has(edge.from))) if (parsed<GraphEdge>(value).to === edge.to) return;
      const linkAt = pending.number(LINK_KEY);
      pending.put(LINK_KEY, encodeNumber(linkAt + 1));
      const linkRank = rankOf(linkAt);
      const value = json(edge);
      if (pending.keepsTotals) moveTotals(pending, 0, value.length, 0);
      rescoped(pending, edge, () => pending.put(layout.E.entry(edge.from, edge.kind, "out", linkRank, edge.to), value));
      pending.put(layout.E.entry(edge.to, edge.kind, "in", linkRank, edge.from), value);
      if (edge.id !== undefined) pending.put(layout.E.linkId(edge.id), json([linkRank, edge]));
      pending.add(layout.E.count(edge.from, edge.kind, "out"), 1);
      pending.add(layout.E.count(edge.to, edge.kind, "in"), 1);
      keepLinkMoment(pending, seq, edge, false);
      keepLinkOrder(pending, edge, true);
      touch(edge.from);
      touch(edge.to);
      farLink(pending, edge, true);
      return;
    }
    case "remove-edge": {
      const edge = primitive.edge;
      for (const [key, value] of pending.scan(layout.E.of(edge.from, edge.kind, "out"))) {
        if (parsed<GraphEdge>(value).to === edge.to) unlinkAt(pending, key, value, touch, seq, true);
      }
      return;
    }
  }
}

/*
 * A RECORD AND A LINK OF A CHECKPOINT, written into a group as a port that
 * replayed the log up to it keeps them (Graview HQ
 * feature:f-port-opens-from-checkpoint, `fillFromCheckpoint`): every index
 * entry and count the add would have written, the next rank, who made it and
 * whom it binds, but no op, no head and no stamp, which the checkpoint's
 * graph already carries.
 */

/** The op a checkpoint's writer stands for in `KeptRecord.wrote`: no op's id, so an undo finds none behind it. */
export const CHECKPOINT_WRITE = "";

/** A record of a checkpoint's graph, as the add that made it would have kept it: `seq` the last seq it may have been touched at, `maker` who made it, `wrote` who wrote each field naming a record. */
export function writeCheckpointRecord(pending: Pending, folded: AnyGraphNode, said: { readonly seq: number; readonly maker?: string; readonly wrote?: Readonly<Record<string, string>> }): void {
  // Its id and kind first, as an act writes a record and a fold may not leave it: the same fields, in the order a port that replayed the log keeps them.
  const node = Object.assign({ id: folded.id, kind: folded.kind }, folded) as AnyGraphNode;
  if (pending.record(node.id)) throw new RangeError(`The checkpoint holds the record ${JSON.stringify(node.id)} twice.`);
  pending.fresh.add(node.id);
  if (pending.keepsTotals) moveTotals(pending, 1, recordBytes(node), 0);
  const rankAt = pending.number(RANK_KEY);
  pending.put(RANK_KEY, encodeNumber(rankAt + 1));
  const fields = Object.entries(said.wrote ?? {}).filter(([field]) => !isTouchedField(field));
  const wrote: Wrote | undefined = fields.length > 0 ? Object.fromEntries(fields.map(([field, by]) => [field, { e: [[CHECKPOINT_WRITE, by] as const], c: 1 as const }])) : undefined;
  const record: KeptRecord = { node, rank: rankOf(rankAt), seq: said.seq, ...(wrote ? { wrote } : {}) };
  pending.put(layout.records.entry(node.id), encodeRecord(record));
  if (said.maker !== undefined && pending.get(makerKey(node.id)) === undefined) pending.put(makerKey(node.id), bytesOf(said.maker));
  for (const id of [said.maker, node["author"], personSeatOf(node)]) keepNamed(pending, id);
  if (pending.shape?.people(node.kind)) keepNamed(pending, bare(node.id), node.id, true);
  listed(pending, record, makerKept(pending, node.id), true);
  bind(pending, undefined, node);
  keepRecordOrder(pending, node.id, true);
  if (pending.get(goneKey(node.id)) !== undefined) pending.delete(goneKey(node.id));
  if (pending.get(lastGoneKey(node.id)) !== undefined) pending.delete(lastGoneKey(node.id));
  const unkept = pending.shape?.unkeptBy(node.id);
  if (unkept && pending.get(unkeptKey(node.id)) === undefined) pending.put(unkeptKey(node.id), json(unkept));
  namingWrites(pending, undefined, node);
  fieldWrites(pending, undefined, record);
  wordWrites(pending, undefined, record);
  pending.put(layout.N.changed(node.kind), encodeNumber(said.seq));
}

/** A link of a checkpoint's graph, as the add that made it would have kept it at both its ends, in the next link rank; nothing where the same link is kept already. */
export function writeCheckpointLink(pending: Pending, edge: GraphEdge): void {
  if (!pending.record(edge.from) || !pending.record(edge.to)) throw new RangeError(`The checkpoint holds a “${edge.kind}” link from ${JSON.stringify(edge.from)} to ${JSON.stringify(edge.to)}, and not both of the records it joins.`);
  for (const [, value] of pending.scan(layout.E.of(edge.from, edge.kind, "out"), pending.fresh.has(edge.from))) if (parsed<GraphEdge>(value).to === edge.to) return;
  const linkAt = pending.number(LINK_KEY);
  pending.put(LINK_KEY, encodeNumber(linkAt + 1));
  const linkRank = rankOf(linkAt);
  const value = json(edge);
  if (pending.keepsTotals) moveTotals(pending, 0, value.length, 0);
  rescoped(pending, edge, () => pending.put(layout.E.entry(edge.from, edge.kind, "out", linkRank, edge.to), value));
  pending.put(layout.E.entry(edge.to, edge.kind, "in", linkRank, edge.from), value);
  if (edge.id !== undefined) pending.put(layout.E.linkId(edge.id), json([linkRank, edge]));
  pending.add(layout.E.count(edge.from, edge.kind, "out"), 1);
  pending.add(layout.E.count(edge.to, edge.kind, "in"), 1);
  keepLinkOrder(pending, edge, true);
  farLink(pending, edge, true);
}

/** A record made and taken out behind a checkpoint, as the removal kept it: the kind it was, and who made it where that is known. */
export function writeCheckpointGone(pending: Pending, id: string, kind: string, maker?: string): void {
  if (pending.get(goneKey(id)) === undefined) pending.put(goneKey(id), bytesOf(kind));
  if (maker !== undefined && pending.get(makerKey(id)) === undefined) pending.put(makerKey(id), bytesOf(maker));
  keepNamed(pending, maker);
}

/** Takes one link out at both its ends, found from one end's entry. */
function unlinkAt(pending: Pending, key: Key, value: Bytes, touch: (id: string) => void, seq: number, stood: boolean): void {
  const edge = parsed<GraphEdge>(value);
  keepLinkMoment(pending, seq, edge, stood);
  keepLinkOrder(pending, edge, false);
  const linkRank = decodeKey(key)[4] as string;
  if (pending.keepsTotals) moveTotals(pending, 0, -value.length, 0);
  farLink(pending, edge, false);
  rescoped(pending, edge, () => pending.delete(layout.E.entry(edge.from, edge.kind, "out", linkRank, edge.to)));
  pending.delete(layout.E.entry(edge.to, edge.kind, "in", linkRank, edge.from));
  if (edge.id !== undefined) pending.delete(layout.E.linkId(edge.id));
  pending.add(layout.E.count(edge.from, edge.kind, "out"), -1);
  pending.add(layout.E.count(edge.to, edge.kind, "in"), -1);
  touch(edge.from);
  touch(edge.to);
}

/*
 * A PEOPLE KIND'S LINKS IN THE ORDER OF THEIR FAR ENDS (E, format 3). A
 * seat's `own` and `via` sight reach what its record's links reach, so its
 * list of a kind is that record's links to the kind, in the kind's rank:
 * kept as `layout.E.far`, one entry a link, with a count of the live records
 * of each kind the links reach (each once, however many links join them),
 * of those each seat made, and of those each relation joins, so a count is
 * a few reads, not every link.
 */
const across = (direction: LinkDirection): LinkDirection => (direction === "out" ? "in" : "out");

/** One link added or taken out, at each end that is a people kind's record: its entry there, and the counts where it is the first or last link to its far end. */
function farLink(pending: Pending, edge: GraphEdge, adding: boolean): void {
  farSide(pending, edge.from, edge.to, edge.kind, "out", adding);
  farSide(pending, edge.to, edge.from, edge.kind, "in", adding);
}

/** One end of a link added or taken out, where that end (`me`) is a people kind's record: its entry there, and the counts where it is the first or last link to its far end. What the indexing phase of a change builds a people kind's entries again with, a link at a time. */
export function farSide(pending: Pending, me: string, far: string, relation: string, direction: LinkDirection, adding: boolean): void {
  const shape = pending.shape;
  if (!shape) return;
  const mine = pending.record(me);
  if (!mine || !shape.people(mine.node.kind)) return;
  // Only a link at a people kind's record writes a far end: a group that writes none fences none of the steps.
  pending.readingFarEnds();
  const other = pending.record(far);
  if (!other) return;
  const key = layout.E.far(me, other.node.kind, other.rank, far, relation, direction);
  // Whether any link, and any link of this relation, still joins the two.
  const joined = (): { readonly any: boolean; readonly relation: boolean } => {
    const links = pending.scan(layout.E.farRecord(me, other.node.kind, other.rank, far), pending.fresh.has(far));
    return { any: links.length > 0, relation: links.some(([one]) => decodeKey(one)[5] === relation) };
  };
  if (adding) {
    const was = joined();
    pending.put(key, new Uint8Array(0));
    if (!live(other.node)) return;
    if (!was.any) farCounted(pending, me, other.node.kind, makerKept(pending, far), 1);
    if (!was.relation) pending.add(layout.E.farRelationCount(me, other.node.kind, relation), 1);
  } else {
    pending.delete(key);
    if (!live(other.node)) return;
    const is = joined();
    if (!is.any) farCounted(pending, me, other.node.kind, makerKept(pending, far), -1);
    if (!is.relation) pending.add(layout.E.farRelationCount(me, other.node.kind, relation), -1);
  }
}

function farCounted(pending: Pending, me: string, kind: string, maker: string | undefined, by: number): void {
  pending.add(layout.E.farCount(me, kind), by);
  if (maker !== undefined) pending.add(layout.E.farMadeCount(me, kind, maker), by);
}

/** One link kept at a record, as its entry in E says it: the relation, which way, and the record at its other end. */
export interface KeptLink {
  readonly relation: string;
  readonly direction: LinkDirection;
  readonly other: string;
}

/** Every link kept at a record, both ways, as committed and as written since: one range of E, not the app's links. */
export function linksOf(pending: Pending, id: string): KeptLink[] {
  return pending.scan(layout.E.ofRecord(id)).map(([key]) => {
    const [, , relation, direction, , other] = decodeKey(key) as [string, string, string, LinkDirection, string, string];
    return { relation, direction, other };
  });
}

/**
 * A RECORD WHOSE KIND, RANK, LIFE OR MAKER CHANGED, OR ONE ADDED WHERE NONE
 * STOOD, as the far end of its links: its entries at each people kind's
 * record it is linked to are kept under what it is now, and their counts
 * moved. Where it became a people kind's record, stopped being one, or was
 * added as one, its own entries are written whole or taken out. Each costs a
 * read of the record's links, as taking it out does.
 */
function refar(pending: Pending, before: KeptRecord | undefined, after: KeptRecord, makerBefore: string | undefined, makerAfter: string | undefined, kept?: readonly KeptLink[]): void {
  const shape = pending.shape;
  if (!shape) return;
  const id = after.node.id;
  const wasPeople = before !== undefined && shape.people(before.node.kind);
  const isPeople = shape.people(after.node.kind);
  // A record where none stood is new at the far end of every link already kept at it, as one whose kind, rank or life moved is.
  const moved = before === undefined || before.node.kind !== after.node.kind || before.rank !== after.rank || live(before.node) !== live(after.node) || makerBefore !== makerAfter;
  if (!moved && wasPeople === isPeople) return;
  const links = kept ?? linksOf(pending, id);
  // A record added where none stood and no link is kept at: nothing to write. One that was a people kind's record drops what it kept, links or none.
  if (before === undefined && links.length === 0) return;
  pending.readingFarEnds();
  const self = links.some((link) => link.other === id);
  if (moved) {
    const byOther = new Map<string, { relation: string; direction: LinkDirection }[]>();
    for (const link of links) if (link.other !== id) byOther.set(link.other, [...(byOther.get(link.other) ?? []), link]);
    for (const [other, joined] of byOther) {
      const end = pending.record(other);
      if (!end || !shape.people(end.node.kind)) continue;
      for (const link of joined) {
        if (before) pending.delete(layout.E.far(other, before.node.kind, before.rank, id, link.relation, across(link.direction)));
        pending.put(layout.E.far(other, after.node.kind, after.rank, id, link.relation, across(link.direction)), new Uint8Array(0));
      }
      if (before && live(before.node)) farCounted(pending, other, before.node.kind, makerBefore, -1);
      if (live(after.node)) farCounted(pending, other, after.node.kind, makerAfter, 1);
      for (const relation of new Set(joined.map((link) => link.relation))) {
        if (before && live(before.node)) pending.add(layout.E.farRelationCount(other, before.node.kind, relation), -1);
        if (live(after.node)) pending.add(layout.E.farRelationCount(other, after.node.kind, relation), 1);
      }
    }
  }
  // Its own entries: taken out where it is no longer a people kind's record, written again where it became one, or where it is linked to itself and moved.
  if (wasPeople && (!isPeople || (self && moved))) dropFarEnds(pending, id);
  if (isPeople && (!wasPeople || (self && moved))) keepFarEnds(pending, after, makerAfter, links);
}

/** Every entry and count a people kind's record keeps by its far ends, taken out. */
export function dropFarEnds(pending: Pending, id: string, fenced = true): void {
  if (fenced) pending.readingFarEnds();
  for (const [key] of pending.scan(layout.E.farOfRecord(id))) pending.delete(key);
  for (const [key] of pending.scan(layout.E.farCountsOfRecord(id))) pending.delete(key);
  for (const [key] of pending.scan(layout.E.farRelationCountsOfRecord(id))) pending.delete(key);
}

/** A people kind's record's entries by its far ends, written whole from its links, with their counts, over whatever it kept. */
export function keepFarEnds(pending: Pending, record: KeptRecord, maker: string | undefined, links: readonly KeptLink[] = linksOf(pending, record.node.id)): number {
  pending.readingFarEnds();
  const id = record.node.id;
  // Written whole: nothing it kept before stands under what is written now.
  dropFarEnds(pending, id);
  const counted = new Set<string>();
  const byRelation = new Set<string>();
  let entries = 0;
  for (const link of links) {
    const far = link.other === id ? record : pending.record(link.other);
    if (!far) continue;
    pending.put(layout.E.far(id, far.node.kind, far.rank, link.other, link.relation, link.direction), new Uint8Array(0));
    entries++;
    if (!live(far.node)) continue;
    const relationOnce = JSON.stringify([link.other, link.relation]);
    if (!byRelation.has(relationOnce)) {
      byRelation.add(relationOnce);
      pending.add(layout.E.farRelationCount(id, far.node.kind, link.relation), 1);
    }
    if (counted.has(link.other)) continue;
    counted.add(link.other);
    farCounted(pending, id, far.node.kind, link.other === id ? maker : makerKept(pending, link.other), 1);
  }
  return entries;
}

/*
 * F: A LIVE RECORD'S ENTRY UNDER EACH VALUE OF THE FIELDS A `where` SIGHT
 * LEADS WITH, by its kind, the field, the value as `indexedPart` keys it,
 * its rank and its id, with a count per value. Written where the record is
 * added, changed (its value, its kind, its life) or taken out; a write that
 * leaves every such value as it was writes nothing here. A field held
 * unique within a relation is kept once more under each record its own
 * links of the relation reach, as the group has written them so far, or
 * under none (`scopedField`); `relation` alone those of one relation. A
 * record set aside is kept under each value of its own fields apart
 * (`F.aside`), with no count and never by scope.
 */
export function fieldEntries(pending: Pending, record: KeptRecord | undefined, relation?: string, skip?: (name: string) => boolean): Map<string, FieldEntry> {
  const out = new Map<string, FieldEntry>();
  const shape = pending.shape;
  if (!record || !shape) return out;
  const { node, rank } = record;
  // A record set aside is kept by each value apart, uncounted, and never by scope: only a sight that follows it reads it.
  if (!live(node)) {
    for (const name of shape.indexed(node.kind)) {
      if (relation !== undefined || scopedOf(name) !== undefined || skip?.(name) || !Object.hasOwn(node, name)) continue;
      const part = indexedPart((node as Record<string, unknown>)[name]);
      if (part === undefined) continue;
      const key = layout.F.aside(node.kind, name, part, rank, node.id);
      out.set(hexOf(key), { key });
    }
    return out;
  }
  for (const name of shape.indexed(node.kind)) {
    const scoped = scopedOf(name);
    if ((relation !== undefined && scoped?.relation !== relation) || skip?.(name)) continue;
    const field = scoped?.field ?? name;
    if (!Object.hasOwn(node, field)) continue;
    const part = indexedPart((node as Record<string, unknown>)[field]);
    if (part === undefined) continue;
    const scopes: (string | null)[] = scoped ? [...new Set(pending.scan(layout.E.of(node.id, scoped.relation, "out"), pending.fresh.has(node.id)).map(([key]) => decodeKey(key).at(-1) as string))] : [];
    for (const values of scoped ? (scopes.length > 0 ? scopes : [null]).map((scope) => [scope, part]) : [part]) {
      const key = layout.F.entry(node.kind, name, values, rank, node.id);
      out.set(hexOf(key), { key, count: layout.F.count(node.kind, name, values) });
    }
  }
  return out;
}

/** A record's entries in F for the fields `skip` leaves, written where none are kept: what the indexing phase of a change builds F's changed fields again with, a record at a time. */
export function fieldsKept(pending: Pending, record: KeptRecord, skip?: (name: string) => boolean): void {
  entryWrites(pending, new Map(), fieldEntries(pending, record, undefined, skip));
}

function fieldWrites(pending: Pending, before: KeptRecord | undefined, after: KeptRecord | undefined): void {
  // A write that leaves a field held within a relation, the kind and the record's life as they were leaves its entries by scope as they were: its links are not read for them.
  const alike = before !== undefined && after !== undefined && before.rank === after.rank && before.node.kind === after.node.kind && live(before.node) === live(after.node);
  const skip = alike ? (name: string) => { const field = scopedOf(name)?.field; return field !== undefined && JSON.stringify(indexedPart((before.node as Record<string, unknown>)[field])) === JSON.stringify(indexedPart((after.node as Record<string, unknown>)[field])); } : undefined;
  entryWrites(pending, fieldEntries(pending, before, undefined, skip), fieldEntries(pending, after, undefined, skip));
}

/** A link of a relation made or taken out from a record: where the record holds a field unique within it, its entries by scope written again. */
function rescoped(pending: Pending, edge: GraphEdge, change: () => void): void {
  const record = pending.shape?.scopes.has(edge.kind) ? pending.record(edge.from) : undefined;
  const kept = record !== undefined && pending.shape!.indexed(record.node.kind).some((name) => scopedOf(name)?.relation === edge.kind);
  const was = kept ? fieldEntries(pending, record, edge.kind) : undefined;
  change();
  if (was) entryWrites(pending, was, fieldEntries(pending, record, edge.kind));
}

/** One entry of F, and the count of its value; none for a record set aside. */
export interface FieldEntry {
  readonly key: Key;
  readonly count?: Key;
}

function entryWrites(pending: Pending, was: ReadonlyMap<string, FieldEntry>, is: ReadonlyMap<string, FieldEntry>): void {
  for (const [hex, one] of was)
    if (!is.has(hex)) {
      pending.delete(one.key);
      if (one.count) pending.add(one.count, -1);
    }
  for (const [hex, one] of is)
    if (!was.has(hex)) {
      pending.put(one.key, new Uint8Array(0));
      if (one.count) pending.add(one.count, 1);
    }
}

/*
 * T, THE WORDS A RECORD IS FOUND BY (D12; Graview HQ feature:f-port-words-search).
 * Each record, live or set aside, is kept under each folded word of each
 * text it is searched by (`wordsOfRecord`: its name, its readable fields,
 * its id), by kind and field; and each word a record of a
 * kind's field holds is kept once in the dictionary while one does. A write
 * that leaves a record's words as they were writes nothing here.
 */

/** A record's postings in T, by key. */
function wordEntries(pending: Pending, record: KeptRecord | undefined): Map<string, { readonly key: Key; readonly term: readonly [kind: string, field: string, term: string] }> {
  const out = new Map<string, { readonly key: Key; readonly term: readonly [string, string, string] }>();
  const words = pending.shape?.words;
  if (!record || !words) return out;
  const { node } = record;
  for (const [field, term] of words(node)) {
    const key = layout.T.posting(node.kind, field, term, node.id);
    out.set(hexOf(key), { key, term: [node.kind, field, term] });
  }
  return out;
}

function wordWrites(pending: Pending, before: KeptRecord | undefined, after: KeptRecord | undefined): void {
  if (!pending.shape?.words || (before === undefined && after === undefined)) return;
  const was = wordEntries(pending, before);
  const is = wordEntries(pending, after);
  const emptied = new Map<string, readonly [string, string, string]>();
  for (const [hex, one] of was)
    if (!is.has(hex)) {
      pending.delete(one.key);
      emptied.set(JSON.stringify(one.term), one.term);
    }
  for (const [hex, one] of is) if (!was.has(hex)) wordKept(pending, one.key, one.term);
  // A word no record of the kind's field holds any longer leaves the dictionary.
  for (const [said, [kind, field, term]] of emptied) {
    if ([...is.values()].some((one) => JSON.stringify(one.term) === said)) continue;
    if (pending.scanSome(layout.T.postings(kind, field, term), 1).length === 0) pending.delete(layout.T.term(kind, field, term));
  }
}

function wordKept(pending: Pending, key: Key, [kind, field, term]: readonly [string, string, string]): void {
  pending.put(key, new Uint8Array(0));
  pending.put(layout.T.term(kind, field, term), new Uint8Array(0));
}

/** A record's postings and their words in T, written: what building T for a port written before it kept it writes, a record at a time. */
export function wordsKept(pending: Pending, record: KeptRecord): void {
  for (const one of wordEntries(pending, record).values()) wordKept(pending, one.key, one.term);
}

/** A record of the people kind bound to a seat, kept by seat so `personBoundTo` is one read. */
function bind(pending: Pending, before: AnyGraphNode | undefined, after: AnyGraphNode | undefined): void {
  const was = before ? personSeatOf(before) : undefined;
  const is = after ? personSeatOf(after) : undefined;
  if (was === is) return;
  if (was !== undefined) pending.delete(seatKey(was, before!.id));
  if (is !== undefined) {
    pending.put(seatKey(is, after!.id), new Uint8Array(0));
    // Bound again: whom it was bound to before a checkpoint is no longer who it is.
    if (pending.get(boundBeforeKey(is)) !== undefined) pending.delete(boundBeforeKey(is));
  }
}

/*
 * THE RECORDS A FIELD THEY CANNOT DO WITHOUT NAMES. A seat is not served a
 * record whose required field names a record the seat may not see (the
 * memory store's seat lens withholds it whole), so it is not counted
 * either: a count that held it would tell the seat it is there. Two keys
 * keep what a count must leave out, without reading the kind:
 *
 *   ["meta", "val", string, id]    each string a record's required fields hold that can name a record
 *   ["meta", "names", kind, id]    a live record whose required fields name records there now: { n: ids, m: maker }
 *   ["meta", "names#", kind]       how many entries the second holds for a kind, so a count reads no more of them than its budget
 *   ["meta", "unkept", id]         a record whose id a string the first does not keep may hold: the kinds that may hold it
 *
 * The first finds, when a record is added or taken out, the records whose
 * fields name its id, so their entry in the second is written again.
 *
 * A string can name a record only where it is shaped as an id (`idShaped`)
 * and is not one of the choices its field is held to: a title with a space
 * in it, a long text, a state, are none of them kept. A record whose id is
 * one of those (not shaped as one, or a choice a required field holds) is
 * kept in the fourth, and a count of a kind that may hold it judges each
 * record as the page does, under the budget.
 */
/** The kind a record was, kept once it is taken out: an id a field still names is judged as a record of that kind, as the memory store judges it from its log. */
export const goneKey = (id: string): Key => encodeKey(["meta", "gone", id]);
/** A record as it last stood, kept once it is taken out: a seat's sight judges what it may be told of the record by it, as the memory store judges it from its log (`lastStateOf`). */
export const lastGoneKey = (id: string): Key => encodeKey(["meta", "last", id]);
/** What `lastGoneKey` keeps: the seq of the removal, so a trim of the log past it forgets it (`trimStep`), and the record. */
export interface LastGone {
  readonly s: number;
  readonly n: { readonly id: string; readonly kind: string } & Record<string, unknown>;
}
export const valKey = (value: string, id: string): Key => encodeKey(["meta", "val", value, id]);
export const valRange = (value: string): KeyRange => prefixRange(["meta", "val", value]);
export const namesKey = (kind: string, id: string): Key => encodeKey(["meta", "names", kind, id]);
export const namesRange = (kind: string): KeyRange => prefixRange(["meta", "names", kind]);
export const namesCountKey = (kind: string): Key => encodeKey(["meta", "names#", kind]);
export const unkeptKey = (id: string): Key => encodeKey(["meta", "unkept", id]);
export const EVERY_UNKEPT: KeyRange = prefixRange(["meta", "unkept"]);
/** Every string, every record's entry and every kind's count the names keep. */
export const EVERY_VAL: KeyRange = prefixRange(["meta", "val"]);
export const EVERY_NAMES: KeyRange = prefixRange(["meta", "names"]);
export const EVERY_NAMES_COUNT: KeyRange = prefixRange(["meta", "names#"]);

/** A record's entry among the records that name others: who it names, and who made it. */
export interface Naming {
  readonly n: readonly string[];
  readonly m?: string;
}

/** Every string a record's required fields hold that can name a record, as the seat lens reads them (`namesUnseen`): values, items and keys shaped as an id and not a choice the field is held to; never the id, the kind or the four stamps. */
function requiredStrings(pending: Pending, node: AnyGraphNode | undefined): Set<string> {
  const out = new Set<string>();
  const shape = pending.shape;
  if (!node || !shape) return out;
  const walk = (value: unknown, choices: ReadonlySet<string> | undefined): void => {
    if (typeof value === "string") {
      if (idShaped(value) && !choices?.has(value)) out.add(value);
    } else if (Array.isArray(value)) for (const one of value) walk(one, choices);
    else if (value !== null && typeof value === "object")
      for (const key in value) {
        if (!Object.hasOwn(value, key)) continue;
        if (idShaped(key)) out.add(key);
        walk((value as Record<string, unknown>)[key], undefined);
      }
  };
  for (const field in node) {
    if (!Object.hasOwn(node, field) || field === "id" || field === "kind" || TOUCHED_FIELDS.includes(field)) continue;
    if (shape.required(node.kind, field)) walk((node as Record<string, unknown>)[field], shape.choices(node.kind, field));
  }
  return out;
}

/** A record's entry among those that name others, written again: under its kind now, and no longer under the kind it was. */
function renamed(pending: Pending, id: string, wasKind: string | undefined): void {
  const record = pending.record(id);
  const drop = (kind: string): void => {
    if (pending.get(namesKey(kind, id)) === undefined) return;
    pending.delete(namesKey(kind, id));
    pending.add(namesCountKey(kind), -1);
  };
  if (wasKind !== undefined && wasKind !== record?.node.kind) drop(wasKind);
  if (!record) return;
  const names = record && !isArchived(record.node) ? [...requiredStrings(pending, record.node)].filter((one) => pending.get(layout.records.entry(one)) !== undefined || pending.get(goneKey(one)) !== undefined) : [];
  if (names.length === 0) return drop(record.node.kind);
  const maker = makerKept(pending, id);
  if (pending.get(namesKey(record.node.kind, id)) === undefined) pending.add(namesCountKey(record.node.kind), 1);
  pending.put(namesKey(record.node.kind, id), json({ n: names.sort(), ...(maker !== undefined ? { m: maker } : {}) }));
}

/** A record's strings and its own entry among the names, written where none are kept (and counted): what the indexing phase of a change builds the names again with, a record at a time. */
export function namingKept(pending: Pending, node: AnyGraphNode): void {
  for (const one of requiredStrings(pending, node)) pending.put(valKey(one, node.id), new Uint8Array(0));
  renamed(pending, node.id, undefined);
}

/** What a record's write changes of the names: its strings, its own entry, and, where it was added or taken out, the entries of the records that name it. */
function namingWrites(pending: Pending, before: AnyGraphNode | undefined, after: AnyGraphNode | undefined): void {
  if (!pending.shape) return;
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

/**
 * WHAT THE DECLARATION SAID WHEN THE PORT WAS WRITTEN, as the kept indexes
 * read it: which fields a record cannot do without, the choices each is held
 * to, and which kinds are the people. What is kept as naming a record turns
 * on these, so a port written under one declaration is not read under
 * another: it is built again from the log (D10).
 */
export const SHAPE_KEY = encodeKey(["meta", "shape"]);

/** The modules the log last said are on (`setEnabledModules`, FR-12), as the op said them, or null where none was said: written with the first group and each op that says a set, so it is read in one get. */
export const MODULES_KEY = encodeKey(["meta", "modules"]);

/**
 * AN INDEX WRITTEN IN AN EARLIER FORMAT THAN THIS VERSION READS, until
 * something needs the later one: S is written in format 1, though every op
 * this version writes pins the seqs it names (format 2's `Sp`), so a port
 * no trim has touched opens on a version before it. The first trim of the
 * log (`PortStore.trimLog`) pins what S names and writes format 2.
 */
const WRITTEN_FORMATS: Partial<Record<IndexName, number>> = { S: 1 };

/** What the words T keeps turned on when it was written (`KeptShape.wordsSaid`). */
export const WORDS_KEY = encodeKey(["meta", "words"]);

/** The formats this slice writes, and the declaration's shape, once, with the first group. */
export function formatWrites(pending: Pending, shape?: string): void {
  for (const index of KEPT_INDEXES) if (pending.get(formatKey(index)) === undefined) pending.put(formatKey(index), encodeNumber(WRITTEN_FORMATS[index] ?? INDEX_FORMATS[index]));
  // The order a fingerprint reads the graph in, whole from the first group: a port written before it kept one builds it in steps (`stepSnapshotOrder`).
  if (pending.get(formatKey("Z")) === undefined) pending.put(formatKey("Z"), encodeNumber(INDEX_FORMATS.Z));
  if (pending.get(SNAPSHOT_ORDER_AT) === undefined) pending.put(SNAPSHOT_ORDER_AT, encodeNumber(0));
  if (shape !== undefined && pending.get(SHAPE_KEY) === undefined) pending.put(SHAPE_KEY, bytesOf(shape));
  const words = pending.shape?.wordsSaid;
  if (words !== undefined && pending.get(WORDS_KEY) === undefined) pending.put(WORDS_KEY, bytesOf(words));
  // No set of modules said yet: a port written before it kept one has no key, and is read from its log.
  if (pending.get(MODULES_KEY) === undefined) pending.put(MODULES_KEY, json(null));
}

export { keptHead };
export type { LinkDirection };
