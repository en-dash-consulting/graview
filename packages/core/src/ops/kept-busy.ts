import { isUnset, UNSET, type Primitive } from "../graph/primitives.js";
import { edgeId, type GraphEdge, type GraphSnapshot } from "../graph/types.js";
import { applySplice } from "../text/splice.js";
import type { Epoch } from "./log.js";
import type { Operation } from "./types.js";
import { WITHHELD_AUTHOR, WITHHELD_INTENT } from "./withheld.js";
import { busyReadOf, keepsBusy, LENT, type BusyMark, type BusyMarks } from "./busy-held.js";

/**
 * A RECORD KEPT AS BUSY, SERVED AS IT READ ONCE KEPT SO (`Operation.keptBusy`).
 *
 * A connection that keeps a record as Busy says so on each op of the
 * change that does it, naming the record and the fields and links of it
 * that are kept so. From then on every seat but the owner's and the
 * host's is served what those fields and links held, at every moment up
 * to and through that change, as they held them once it was made: in each
 * op, in each epoch's graph, in the app at a moment, in the archive and in
 * an export. Each op up to it that touched the record is served withheld
 * in its place, its values replaced rather than taken off, so a record
 * that cannot do without a field still loads, and the ops still fold to
 * the graph each seat is served.
 *
 * Only a change the host's own system made says it: one any other author
 * says is not read.
 */

export type { BusyMark, BusyMarks } from "./busy-held.js";
export { keepsBusy, lendBusyMarks } from "./busy-held.js";

const NONE: BusyMarks = new Map();

/**
 * WHAT ONE OP KEEPS AS BUSY: the record it says, each record it says
 * follows it (`KeptBusy.followers`) with the fields it names of each, and
 * each field it writes of another record — one that follows it (`derives`)
 * and takes its values — as of the same change. Nothing for an op that
 * keeps nothing.
 */
export function keptBy(op: Operation): { readonly id: string; readonly fields: readonly string[]; readonly edges: readonly string[] }[] {
  if (!keepsBusy(op)) return [];
  const kept = op.keptBusy!;
  const out = [{ id: kept.id, fields: [...(kept.fields ?? [])], edges: [...(kept.edges ?? [])] }];
  const others = new Map<string, Set<string>>();
  // And each record the change said follows it, with the fields it keeps of each, though the change write none of them.
  for (const follower of kept.followers ?? []) if (follower.id !== kept.id) others.set(follower.id, new Set([...(others.get(follower.id) ?? []), ...follower.fields]));
  for (const primitive of op.primitives) {
    const id = primitive.op === "patch-node" || primitive.op === "splice-text" ? primitive.id : undefined;
    if (id === undefined || id === kept.id) continue;
    let fields = others.get(id);
    if (!fields) others.set(id, (fields = new Set()));
    if (primitive.op === "patch-node") for (const field of Object.keys(primitive.after)) fields.add(field);
    else if (primitive.op === "splice-text") fields.add(primitive.field);
  }
  for (const [id, fields] of others) out.push({ id, fields: [...fields], edges: [] });
  return out;
}

/**
 * The later of two marks of one record, with what either keeps; the later
 * one's reading, else the earlier's. Read right only where the later mark
 * was read over the earlier (`read`'s seeds, a checkpoint's marks), so it
 * keeps all the earlier keeps as of its own change. The port's marks are
 * merged by it too (`keepBusyMark`).
 */
export function mergedMark(was: BusyMark | undefined, next: BusyMark): BusyMark {
  if (!was) return next;
  const [early, late] = was.through > next.through ? [next, was] : [was, next];
  const fields = [...new Set([...early.fields, ...late.fields])];
  const edges = [...new Set([...(early.edges ?? []), ...(late.edges ?? [])])];
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const from = late.fields.includes(field) ? late.values : early.values;
    if (Object.hasOwn(from, field)) values[field] = from[field];
  }
  const links = [...new Set([...(late.links ?? []), ...(early.links ?? []).filter((link) => !late.edges?.length || !late.edges.some((edge) => link.startsWith(`${edge} `)))])];
  return { id: late.id, fields, ...(edges.length > 0 ? { edges } : {}), through: late.through, values, ...(links.length > 0 ? { links } : {}) };
}

/** What a log keeps as Busy, from the ops it holds and the marks its epochs carried, read once each time it grows with a new one. */
interface LogLike {
  all(): readonly Operation[];
  epochs(): readonly Epoch[];
}
const READ = new WeakMap<object, { readonly length: number; readonly last: Operation | undefined; readonly first: Operation | undefined; readonly epochs: number; readonly lastEpoch: Epoch | undefined; readonly marks: BusyMarks }>();

/** Every record a log keeps as Busy (`BusyMark`): read again only when an op that keeps one, or an epoch, comes. The same map while nothing new is kept. */
export function busyMarksIn(log: LogLike): BusyMarks {
  const { ops, epochs } = busyReadOf(log);
  const held = READ.get(log);
  if (held && held.first === ops[0] && held.epochs === epochs.length && held.lastEpoch === epochs.at(-1)) {
    if (held.length === ops.length && held.last === ops.at(-1)) return held.marks;
    if (held.length < ops.length && ops[held.length - 1] === held.last && !ops.slice(held.length).some(keepsBusy)) {
      READ.set(log, { ...held, length: ops.length, last: ops.at(-1) });
      return held.marks;
    }
  }
  const marks = read(ops, epochs);
  READ.set(log, { length: ops.length, last: ops.at(-1), first: ops[0], epochs: epochs.length, lastEpoch: epochs.at(-1), marks });
  return marks;
}

/**
 * WHAT A READING OF PART OF A LOG KEEPS AS BUSY (an archive read a chunk at
 * a time): `ops`, oldest first, from the app as it stood at their first seq
 * (`base`), over what the store keeps (`seeds`), each record they keep so
 * as it read once kept so. The same as the whole log reads for every
 * change from the first of them on.
 */
export function busyMarksOver(ops: readonly Operation[], base: GraphSnapshot, seeds?: BusyMarks): BusyMarks {
  const first = ops[0]?.seq ?? 0;
  const read_ = read(ops, [{ seq: first, base } as unknown as Epoch]);
  if (!seeds || seeds.size === 0) return read_;
  if (read_.size === 0) return seeds;
  const out = new Map(seeds);
  for (const [id, mark] of read_) out.set(id, covers(seeds.get(id), mark) ? seeds.get(id)! : mergedMark(seeds.get(id), mark));
  return out;
}

/** Whether a mark read through a later change already keeps all another keeps: it says the record as it read then, and stands. */
const covers = (was: BusyMark | undefined, next: { readonly through: number; readonly fields: readonly string[]; readonly edges?: readonly string[] }): boolean =>
  was !== undefined && was.through >= next.through && next.fields.every((field) => was.fields.includes(field)) && (next.edges ?? []).every((edge) => (was.edges ?? []).includes(edge));

/**
 * WHAT OPS KEEP AS BUSY WHERE THE RECORD AS IT STOOD AFTER THEM IS NOT READ
 * (ops a host names, a page behind the horizon): each record they keep so
 * that `seeds` do not already keep through them, its fields and links as
 * the seat is served it now (`now`). A field not set now is served unset.
 */
export function busyMarksSaidNow(ops: readonly Operation[], now: (id: string) => { readonly node: Readonly<Record<string, unknown>> | undefined; readonly links: readonly GraphEdge[] }, seeds?: BusyMarks): BusyMarks {
  let out: Map<string, BusyMark> | undefined;
  for (const op of [...ops].sort((a, b) => a.seq - b.seq))
    for (const kept of keptBy(op)) {
      const was = (out ?? seeds)?.get(kept.id);
      if (covers(was, { ...kept, through: op.seq })) continue;
      out ??= new Map(seeds);
      const fields = [...new Set([...(was?.fields ?? []), ...kept.fields])];
      const edges = [...new Set([...(was?.edges ?? []), ...kept.edges])];
      const { node, links } = now(kept.id);
      const values: Record<string, unknown> = {};
      for (const field of fields) if (node && Object.hasOwn(node, field) && !isUnset(node[field])) values[field] = node[field];
      const held = edges.length > 0 ? links.filter((edge) => edge.from === kept.id && edges.includes(edge.kind)).map(edgeId) : [];
      out.set(kept.id, mergedMark(was, { id: kept.id, fields, ...(edges.length > 0 ? { edges, links: held } : {}), through: Math.max(op.seq, was?.through ?? op.seq), values }));
    }
  return out ?? seeds ?? NONE;
}

/** What `ops` and `epochs` keep as Busy, over what was kept before them (`seeds`): a record kept again reads what either kept as of the later change. */
function read(ops: readonly Operation[], epochs: readonly Epoch[], seeds?: BusyMarks): BusyMarks {
  const out = new Map<string, BusyMark>(seeds);
  for (const epoch of epochs) for (const mark of epoch.keptBusy ?? []) out.set(mark.id, mergedMark(out.get(mark.id), mark));
  const said = new Map<string, { fields: Set<string>; edges: Set<string>; through: number }>();
  for (const op of ops)
    for (const kept of keptBy(op)) {
      let one = said.get(kept.id);
      // What a mark carried from before keeps is kept still, and read again as of the later change.
      const carried = out.get(kept.id);
      if (!one) said.set(kept.id, (one = { fields: new Set(carried?.fields), edges: new Set(carried?.edges), through: op.seq }));
      for (const field of kept.fields ?? []) one.fields.add(field);
      for (const edge of kept.edges ?? []) one.edges.add(edge);
      one.through = Math.max(one.through, op.seq);
    }
  if (said.size === 0) return out.size === 0 ? NONE : out;
  // Each record as it stood, read from where the log begins: the epoch at or before its first op, and each epoch after it.
  const first = ops[0]?.seq ?? 0;
  const begins = [...epochs].filter((epoch) => epoch.seq <= first).sort((a, b) => b.seq - a.seq)[0];
  const later = new Map(epochs.filter((epoch) => epoch.seq > first || (epoch.seq === first && epoch !== begins)).map((epoch) => [epoch.seq, epoch]));
  const state = new Map<string, { node: Record<string, unknown> | undefined; links: Set<string> }>();
  const reset = (base: GraphSnapshot): void => {
    const nodes = new Map<string, Record<string, unknown>>();
    for (const node of base.nodes) if (said.has(node.id)) nodes.set(node.id, node as Record<string, unknown>);
    const links = new Map<string, string[]>();
    for (const edge of base.edges) if (said.get(edge.from)?.edges.has(edge.kind)) (links.get(edge.from) ?? links.set(edge.from, []).get(edge.from)!).push(edgeId(edge));
    for (const id of said.keys()) {
      const node = nodes.get(id);
      state.set(id, { node: node ? { ...node } : undefined, links: new Set(links.get(id)) });
    }
  };
  if (begins) reset(begins.base);
  else for (const id of said.keys()) state.set(id, { node: undefined, links: new Set() });
  for (const op of ops) {
    const epoch = later.get(op.seq);
    if (epoch) reset(epoch.base);
    for (const primitive of op.primitives) {
      const id = primitive.op === "add-node" || primitive.op === "remove-node" ? primitive.node.id : primitive.op === "patch-node" || primitive.op === "splice-text" ? primitive.id : primitive.edge.from;
      const one = said.get(id);
      const now = state.get(id);
      if (!one || !now || op.seq > one.through) continue;
      switch (primitive.op) {
        case "add-node":
          now.node = { ...primitive.node };
          break;
        case "remove-node":
          now.node = undefined;
          break;
        case "patch-node":
          if (now.node) for (const [field, value] of Object.entries(primitive.after)) isUnset(value) ? delete now.node[field] : (now.node[field] = value);
          break;
        case "splice-text": {
          const text = now.node?.[primitive.field];
          if (now.node && typeof text === "string") {
            try {
              now.node[primitive.field] = applySplice(text, primitive);
            } catch {
              // A splice the fold refuses is the log's to say: what the record read stands.
            }
          }
          break;
        }
        case "add-edge":
          if (one.edges.has(primitive.edge.kind)) now.links.add(edgeId(primitive.edge));
          break;
        case "remove-edge":
          if (one.edges.has(primitive.edge.kind)) now.links.delete(edgeId(primitive.edge));
          break;
      }
    }
    for (const [id, one] of said) {
      if (one.through !== op.seq) continue;
      const now = state.get(id)!;
      const values: Record<string, unknown> = {};
      for (const field of one.fields) if (now.node && Object.hasOwn(now.node, field) && !isUnset(now.node[field])) values[field] = now.node[field];
      const mark: BusyMark = { id, fields: [...one.fields], ...(one.edges.size > 0 ? { edges: [...one.edges], links: [...now.links] } : {}), through: one.through, values };
      out.set(id, mergedMark(out.get(id), mark));
    }
  }
  return out;
}

/** Every record a store keeps as Busy: its log's, and any it was lent (`lendBusyMarks`). */
export function busyMarksOf(store: { readonly log: LogLike }): BusyMarks {
  const own = busyMarksIn(store.log);
  const given = LENT.get(store);
  if (!given) return own;
  // Lent where the marks could not be read then: read from the store they are of.
  const lent = given instanceof Map ? (given as BusyMarks) : busyMarksOf((given as { readonly from: { readonly log: LogLike } }).from);
  if (own.size === 0) return lent;
  const key = MERGED.get(store);
  if (key?.own === own && key.lent === lent) return key.marks;
  // Read over what was lent, so a record kept again by its own log reads all either keeps as of its own change: never a field at the lent reading past it.
  const { ops, epochs } = busyReadOf(store.log);
  const out = read(ops, epochs, lent);
  MERGED.set(store, { lent, own, marks: out });
  return out;
}
const MERGED = new WeakMap<object, { readonly lent: BusyMarks; readonly own: BusyMarks; readonly marks: BusyMarks }>();

/** A record's fields as a mark serves them: each kept field the value it read, or off where it was not set. The same record where nothing changes. */
function asMarked<N extends object>(node: N, mark: BusyMark): N {
  let out: Record<string, unknown> | undefined;
  for (const field of mark.fields) {
    const has = Object.hasOwn(mark.values, field);
    const value = (node as Record<string, unknown>)[field];
    if (has ? JSON.stringify(value) === JSON.stringify(mark.values[field]) : !Object.hasOwn(node, field)) continue;
    out ??= { ...(node as Record<string, unknown>) };
    if (has) out[field] = mark.values[field];
    else delete out[field];
  }
  return (out ?? node) as N;
}

/** Whether an op is one that keeps this record as Busy (`keptBy`). */
const keepsHere = (op: Operation, id: string): boolean => keepsBusy(op) && keptBy(op).some((one) => one.id === id);

/** A field kept as Busy as a patch says it: its value then, or unset. */
const said = (mark: BusyMark, field: string): unknown => (Object.hasOwn(mark.values, field) ? mark.values[field] : UNSET);

/** Whether a link is one of a record's links kept as Busy. */
const keptLink = (mark: BusyMark | undefined, edge: GraphEdge): mark is BusyMark => mark !== undefined && edge.from === mark.id && (mark.edges ?? []).includes(edge.kind);

/** The primitives of an op at or before a mark's change, as the mark serves them. */
function markedPrimitives(op: Operation, primitives: readonly Primitive[], marks: BusyMarks): Primitive[] {
  const removes = new Set(primitives.flatMap((one) => (one.op === "remove-node" ? [one.node.id] : [])));
  const out: Primitive[] = [];
  for (const primitive of primitives) {
    switch (primitive.op) {
      case "add-node":
      case "remove-node": {
        const mark = marks.get(primitive.node.id);
        out.push(mark && op.seq <= mark.through ? { op: primitive.op, node: asMarked(primitive.node, mark) } : primitive);
        break;
      }
      case "patch-node": {
        const mark = marks.get(primitive.id);
        if (!mark || op.seq > mark.through || !mark.fields.some((field) => Object.hasOwn(primitive.after, field) || Object.hasOwn(primitive.before, field))) {
          out.push(primitive);
          break;
        }
        /*
         * A field kept as Busy reads, up to the change that kept it so, as it
         * read then: from the record added, so no change of it before is
         * said; the change that kept it so says what it reads, so a page that
         * held it before is told.
         */
        const keeping = keepsHere(op, mark.id);
        const before = Object.fromEntries(Object.entries(primitive.before).filter(([field]) => !mark.fields.includes(field)));
        const after = Object.fromEntries(Object.entries(primitive.after).flatMap(([field, value]) => (!mark.fields.includes(field) ? [[field, value]] : keeping ? [[field, said(mark, field)]] : [])));
        if (Object.keys(after).length > 0) out.push({ op: "patch-node", id: primitive.id, before, after });
        break;
      }
      case "splice-text": {
        const mark = marks.get(primitive.id);
        if (!mark || op.seq > mark.through || !mark.fields.includes(primitive.field)) out.push(primitive);
        else if (keepsHere(op, mark.id)) out.push({ op: "patch-node", id: primitive.id, before: {}, after: { [primitive.field]: said(mark, primitive.field) } });
        break;
      }
      case "add-edge": {
        const mark = marks.get(primitive.edge.from);
        if (!keptLink(mark, primitive.edge) || op.seq > mark.through || (mark.links ?? []).includes(edgeId(primitive.edge))) out.push(primitive);
        break;
      }
      case "remove-edge": {
        const mark = marks.get(primitive.edge.from);
        // A link kept as Busy goes with an end the op takes out; otherwise it was never served, nor its going.
        if (!keptLink(mark, primitive.edge) || op.seq > mark.through || ((mark.links ?? []).includes(edgeId(primitive.edge)) && (removes.has(primitive.edge.from) || removes.has(primitive.edge.to)))) out.push(primitive);
        break;
      }
    }
  }
  return out;
}

/** Whether an op touched or named a record kept as Busy at or before its mark's change; or takes back a change to one, at any seq. */
function touchesMarked(op: Operation, marks: BusyMarks): boolean {
  const before = (id: string): boolean => {
    const mark = marks.get(id);
    return mark !== undefined && (op.seq <= mark.through || op.undoes !== undefined);
  };
  for (const primitive of op.primitives) {
    if (primitive.op === "add-node" || primitive.op === "remove-node") {
      if (before(primitive.node.id)) return true;
    } else if (primitive.op === "patch-node" || primitive.op === "splice-text") {
      if (before(primitive.id)) return true;
    } else if (before(primitive.edge.from) || before(primitive.edge.to)) return true;
  }
  const named = (id: string) => {
    const mark = marks.get(id);
    return mark !== undefined && op.seq <= mark.through;
  };
  return op.reads.some(named) || op.writes.some(named) || (op.described ?? []).some(named);
}

/**
 * ONE OP AS A SEAT NOT THE OWNER'S IS SERVED IT, given what the store keeps
 * as Busy: as it is, unless it touched or named a record kept so at or
 * before the change that kept it so (or takes back a change to one) — then
 * withheld in its place, each value of what is kept so the value it read
 * once kept so, and a link kept so served where the record held it then.
 */
export function busyOp(op: Operation, marks: BusyMarks): Operation {
  if (marks.size === 0 || !touchesMarked(op, marks)) return op;
  const primitives = markedPrimitives(op, op.primitives, marks);
  if (op.withheld) return { ...op, primitives };
  return {
    id: op.id,
    seq: op.seq,
    batch: op.batch,
    author: WITHHELD_AUTHOR,
    intent: WITHHELD_INTENT,
    mutation: null,
    primitives,
    reads: op.reads,
    writes: op.writes,
    at: op.at,
    ...(op.undoes !== undefined ? { undoes: op.undoes } : {}),
    // How far readers are served, as `withhold` keeps it.
    ...(op.publishedThrough !== undefined ? { publishedThrough: op.publishedThrough } : {}),
    ...(op.stamps === false ? { stamps: false as const } : {}),
    withheld: true,
  };
}

/** Each op as `busyOp` serves it: the same list where none changes. */
export function busyOps(ops: readonly Operation[], marks: BusyMarks | undefined): readonly Operation[] {
  if (!marks || marks.size === 0) return ops;
  let out: Operation[] | undefined;
  ops.forEach((op, at) => {
    const served = busyOp(op, marks);
    if (served !== op) (out ??= ops.slice(0, at)).push(served);
    else out?.push(op);
  });
  return out ?? ops;
}

/** The app's graph at `seq` (an epoch's base, a moment of it) as a seat not the owner's is served it: each record kept as Busy through a later change as it read once kept so, and only the links of it it held then. */
export function busyBase<G extends GraphSnapshot>(snapshot: G, seq: number, marks: BusyMarks | undefined): G {
  if (!marks || marks.size === 0) return snapshot;
  const at = (id: string): BusyMark | undefined => {
    const mark = marks.get(id);
    return mark && seq <= mark.through ? mark : undefined;
  };
  let changed = false;
  const nodes = snapshot.nodes.map((node) => {
    const mark = at(node.id);
    const out = mark ? asMarked(node, mark) : node;
    if (out !== node) changed = true;
    return out;
  });
  const edges = snapshot.edges.filter((edge) => {
    const mark = at(edge.from);
    const kept = !keptLink(mark, edge) || (mark.links ?? []).includes(edgeId(edge));
    if (!kept) changed = true;
    return kept;
  });
  return changed ? ({ ...snapshot, nodes, edges } as G) : snapshot;
}

/** One record of the app at `seq` as `busyBase` serves it. */
export function busyNode<N extends { readonly id: string }>(node: N, seq: number, marks: BusyMarks | undefined): N {
  const mark = marks?.get(node.id);
  return mark && seq <= mark.through ? asMarked(node, mark) : node;
}

/** Whether a link of the app at `seq` is served as `busyBase` serves it. */
export function busyLinkShown(edge: GraphEdge, seq: number, marks: BusyMarks | undefined): boolean {
  const mark = marks?.get(edge.from);
  return !keptLink(mark, edge) || seq > mark.through || (mark.links ?? []).includes(edgeId(edge));
}

/** Whether any record is kept as Busy through `seq` or later: then the app at `seq` reads otherwise to a seat not the owner's. */
export function busyAt(seq: number, marks: BusyMarks | undefined): boolean {
  if (!marks) return false;
  for (const mark of marks.values()) if (seq <= mark.through) return true;
  return false;
}

/** The marks a checkpoint at `seq` carries: every one whose change goes behind it. */
export function busyMarksBehind(marks: BusyMarks, seq: number): BusyMark[] {
  return [...marks.values()].filter((mark) => mark.through < seq);
}

/**
 * WHETHER TAKING THESE OPS BACK WOULD BRING BACK WHAT IS KEPT AS BUSY: one
 * of them at or before a mark's change writes a field or a link kept so,
 * or adds or takes out a record kept so.
 */
export function takesBackBusy(ops: readonly Operation[], marks: BusyMarks): boolean {
  if (marks.size === 0) return false;
  for (const op of ops)
    for (const primitive of op.primitives) {
      const at = (id: string) => {
        const mark = marks.get(id);
        return mark && op.seq <= mark.through ? mark : undefined;
      };
      switch (primitive.op) {
        case "add-node":
        case "remove-node":
          if (at(primitive.node.id)) return true;
          break;
        case "patch-node": {
          const mark = at(primitive.id);
          if (mark && mark.fields.some((field) => Object.hasOwn(primitive.after, field) || Object.hasOwn(primitive.before, field))) return true;
          break;
        }
        case "splice-text":
          if (at(primitive.id)?.fields.includes(primitive.field)) return true;
          break;
        default:
          if (keptLink(at(primitive.edge.from), primitive.edge)) return true;
      }
    }
  return false;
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
