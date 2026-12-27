import { heldBehindOf } from "./held-behind.js";
import { isUnset, type Primitive } from "../graph/primitives.js";
import { actingAs } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import type { Epoch } from "./log.js";
import type { Operation } from "./types.js";
import { nameTable, plainData } from "../own.js";

/**
 * WHO WROTE EACH FIELD'S VALUE, AND WHEN (FR-55).
 *
 * A seat is served its own words: a field whose value the seat wrote is
 * served as written even when it names a record the seat may not see,
 * because saying back what a seat said tells it nothing — and judging it
 * like anybody else's would tell a seat that guessed an id whether the
 * guess was real. So the seat view has to know who wrote a field's value,
 * at the moment it is served and at every moment of the log it serves.
 *
 * Each op that writes a field is an entry: the seq, and the seat that wrote
 * it — the person, for an agent acting for one. An undo is never the
 * author of what it puts back: the value it restores is the words of
 * whoever wrote it before the op it takes back. Kept as the log goes, like
 * `recordsOf`: a call reads only the ops appended since the last, a log cut
 * back takes out what its cut ops wrote, and a log compacted behind its
 * horizon keeps what was read before it.
 */
export interface Writers {
  /** Who wrote the value a field held just before op `seq` ran; `undefined` when nobody this log knows. */
  writerAt(id: string, field: string, seq: number): string | undefined;
}

interface Entry {
  readonly seq: number;
  readonly by: string | undefined;
}

interface Index {
  base: number;
  end: number;
  read: Operation[];
  readonly fields: Map<string, Entry[]>;
  /** The keys each op wrote, in seq order, to take out again when the log is cut back. */
  readonly written: { readonly seq: number; readonly keys: readonly string[] }[];
  readonly seqOf: Map<string, number>;
  readonly writers: Writers;
}

const keyOf = (id: string, field: string): string => `${id}\u0000${field}`;

const INDEXES = new WeakMap<object, Index>();

/**
 * A fresh index for a log that begins at seq `base`, knowing who wrote the
 * fields its checkpoint kept the writers of (`Epoch.writers`, FR-199): each
 * as written just before the horizon, so a value written behind it and
 * still held is its writer's words from the horizon on.
 */
function indexFrom(base: number, behind?: Readonly<Record<string, Readonly<Record<string, string>>>>): Index {
  const fields = new Map<string, Entry[]>();
  for (const [id, wrote] of Object.entries(behind ?? {})) for (const [field, by] of Object.entries(wrote)) fields.set(keyOf(id, field), [{ seq: base - 1, by }]);
  const writerAt = (id: string, field: string, seq: number): string | undefined => {
    const entries = fields.get(keyOf(id, field));
    if (!entries) return undefined;
    let low = 0;
    let high = entries.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (entries[middle]!.seq < seq) low = middle + 1;
      else high = middle;
    }
    return low === 0 ? undefined : entries[low - 1]!.by;
  };
  return { base, end: base, read: [], fields, written: [], seqOf: new Map(), writers: { writerAt } };
}

/** The fields one primitive writes, by record. */
function writtenBy(primitive: Primitive): readonly [string, readonly string[]] | undefined {
  if (primitive.op === "add-node") return [primitive.node.id, Object.keys(primitive.node).filter((field) => field !== "id" && field !== "kind")];
  if (primitive.op === "patch-node") return [primitive.id, Object.keys(primitive.after).filter((field) => !isUnset(primitive.after[field]))];
  // A splice writes its field: the text as it now stands is the splicer's words, as a whole write's would be.
  if (primitive.op === "splice-text") return [primitive.id, [primitive.field]];
  return undefined;
}

function readInto(index: Index, op: Operation): void {
  const seq = index.end;
  const author = actingAs(op.author as Principal).id;
  // What an undo puts back is the words of whoever wrote them before the op it takes back.
  const undone = op.undoes !== undefined ? index.seqOf.get(op.undoes) : undefined;
  const keys: string[] = [];
  for (const primitive of op.primitives) {
    const written = writtenBy(primitive);
    if (!written) continue;
    const [id, fields] = written;
    for (const field of fields) {
      const by = op.undoes === undefined ? author : undone !== undefined ? index.writers.writerAt(id, field, undone) : undefined;
      const key = keyOf(id, field);
      let entries = index.fields.get(key);
      if (!entries) index.fields.set(key, (entries = []));
      entries.push({ seq, by });
      keys.push(key);
    }
  }
  index.written.push({ seq, keys });
  index.seqOf.set(op.id, seq);
  index.read.push(op);
  index.end++;
}

function cutBack(index: Index, seq: number): void {
  while (index.written.length > 0 && index.written.at(-1)!.seq >= seq) {
    const { keys } = index.written.pop()!;
    for (const key of keys) index.fields.get(key)?.pop();
  }
  for (const op of index.read.slice(seq - index.base)) index.seqOf.delete(op.id);
  index.read.length = seq - index.base;
  index.end = seq;
}

/** A log as `writersOf` reads it: its ops, the seq it has reached, and, for a log compacted behind a checkpoint, its epochs. */
interface WrittenLog {
  all(): readonly Operation[];
  readonly length?: number;
  epochs?(): readonly Epoch[];
}

/** Who wrote each field's value in a log, kept as the log goes (see `Writers`). */
export function writersOf(log: WrittenLog): Writers {
  // The log's own ops, from its horizon: none it holds behind it (`heldBehindOf`).
  const held = heldBehindOf(log);
  const every = log.all();
  const ops = held > 0 ? every.slice(held) : every;
  const end = typeof log.length === "number" ? log.length : ops.length;
  const first = end - ops.length;
  let index = INDEXES.get(log);
  if (index && index.base <= first && first <= index.end) {
    let agreed = Math.min(index.end, end);
    while (agreed > first && ops[agreed - 1 - first] !== index.read[agreed - 1 - index.base]) agreed--;
    if (agreed === first && first > index.base && agreed < index.end) index = undefined;
    else {
      if (agreed < index.end) cutBack(index, agreed);
      if (first > index.base) {
        index.read = index.read.slice(first - index.base);
        index.base = first;
      }
    }
  } else index = undefined;
  if (!index) INDEXES.set(log, (index = indexFrom(first, first > 0 ? [...(log.epochs?.() ?? [])].reverse().find((epoch) => epoch.horizon)?.writers : undefined)));
  for (let seq = index.end; seq < end; seq++) readInto(index, ops[seq - first]!);
  return index.writers;
}

/**
 * WHO WROTE EACH FIELD OF `base` THAT `names` SAYS NAMES A RECORD (here, or
 * in another app: a link's writer is who its far records are read as), as a
 * checkpoint at `seq` keeps it (`Epoch.writers`, FR-199): record id to
 * field to the seat that wrote the value it holds there. A seat is served
 * its own words, so a field it wrote naming a record it may not see is
 * served as written; a store opened on the checkpoint never reads the op
 * that wrote it, and without this would clear it. Only the fields that
 * name a record: a field naming nothing is served whoever wrote it.
 */
export function writersBehind(
  log: WrittenLog,
  seq: number,
  base: readonly { readonly id: string; readonly kind: string }[],
  names: (value: unknown, node: { readonly id: string; readonly kind: string }, field: string) => boolean,
): Record<string, Record<string, string>> {
  const writers = writersOf(log);
  const behind = nameTable<Record<string, string>>();
  for (const node of base) {
    for (const field in node) {
      if (!Object.hasOwn(node, field) || field === "id" || field === "kind" || !names((node as Record<string, unknown>)[field], node, field)) continue;
      const by = writers.writerAt(node.id, field, seq);
      if (by !== undefined) (behind[node.id] ??= nameTable())[field] = by;
    }
  }
  return plainData(behind);
}
