import type { AnyGraphNode, GraphReader } from "../graph/types.js";
import type { DerivesDeclaration } from "../keep-linked.js";
import { busyReadOf, keepsBusy } from "../ops/busy-held.js";
import type { Epoch } from "../ops/log.js";
import type { KeptBusy, Operation } from "../ops/types.js";
import type { AnySchema } from "../schema/schema.js";

/*
 * WHAT FOLLOWS A RECORD KEPT AS BUSY (`KeptBusy.followers`): the records
 * that follow it (`derives`) and the fields of each that take from it,
 * read from the graph as it stands and from the log, so a record that
 * followed it once, and no longer does or is gone, is among them.
 */

interface LogLike {
  all(): readonly Operation[];
  epochs(): readonly Epoch[];
}

/** Every link a log ever held, by its kind, each way; and each record's kind as the log made it. */
interface EverLinked {
  readonly first: Operation | undefined;
  length: number;
  last: Operation | undefined;
  readonly epochs: number;
  readonly lastEpoch: Epoch | undefined;
  /** `kind → from → to`. */
  readonly out: Map<string, Map<string, Set<string>>>;
  /** `kind → to → from`. */
  readonly in: Map<string, Map<string, Set<string>>>;
  readonly kinds: Map<string, string>;
}

const EVER = new WeakMap<object, EverLinked>();

const add = (map: Map<string, Map<string, Set<string>>>, kind: string, one: string, other: string): void => {
  let byKind = map.get(kind);
  if (!byKind) map.set(kind, (byKind = new Map()));
  let ends = byKind.get(one);
  if (!ends) byKind.set(one, (ends = new Set()));
  ends.add(other);
};

function heldLinks(into: EverLinked, ops: readonly Operation[]): void {
  for (const op of ops)
    for (const primitive of op.primitives) {
      if (primitive.op === "add-node" || primitive.op === "remove-node") into.kinds.set(primitive.node.id, primitive.node.kind);
      else if (primitive.op === "add-edge" || primitive.op === "remove-edge") {
        add(into.out, primitive.edge.kind, primitive.edge.from, primitive.edge.to);
        add(into.in, primitive.edge.kind, primitive.edge.to, primitive.edge.from);
      }
    }
}

/** What a log ever linked: read once, and again only for what is new. */
function everLinked(log: LogLike): EverLinked {
  const { ops, epochs } = busyReadOf(log);
  const held = EVER.get(log);
  if (held && held.first === ops[0] && held.epochs === epochs.length && held.lastEpoch === epochs.at(-1) && held.length <= ops.length && (held.length === 0 || ops[held.length - 1] === held.last)) {
    if (held.length < ops.length) heldLinks(held, ops.slice(held.length));
    held.length = ops.length;
    held.last = ops.at(-1);
    return held;
  }
  const made: EverLinked = { first: ops[0], length: ops.length, last: ops.at(-1), epochs: epochs.length, lastEpoch: epochs.at(-1), out: new Map(), in: new Map(), kinds: new Map() };
  for (const epoch of epochs) {
    for (const node of epoch.base.nodes) made.kinds.set(node.id, node.kind);
    for (const edge of epoch.base.edges) {
      add(made.out, edge.kind, edge.from, edge.to);
      add(made.in, edge.kind, edge.to, edge.from);
    }
  }
  heldLinks(made, ops);
  EVER.set(log, made);
  return made;
}

/** The fields a following record may take of `read`, its source's: each taken as it is from one of them (`back`), and each worked out any other way, which may read any. */
function takenOf(derives: DerivesDeclaration, graph: GraphReader, source: AnyGraphNode | undefined, derived: AnyGraphNode | undefined, read: readonly string[]): string[] {
  let worked: readonly string[] = derives.fields ?? [];
  if (derives.fields === undefined && source && derived) {
    try {
      worked = Object.keys(derives.values(graph, source, derived));
    } catch {
      // Nothing it works out is known: what it takes as it is still is.
    }
  }
  return [...new Set([...worked, ...Object.keys(derives.back)])].filter((field) => !Object.hasOwn(derives.back, field) || read.includes(derives.back[field]!));
}

/**
 * THE RECORDS THAT FOLLOW ONE (`derives`), AND WHAT OF EACH FOLLOWS THESE
 * FIELDS OF IT: each field a follower takes from one of `fields` as it is
 * (`back`), and each it works out any other way, which may read any of
 * them, whether or not it works out to anything now; and on, through what
 * follows a follower. A record linked to it once through the relation it
 * follows by is one, as the log says, though it be linked no longer or gone.
 */
export function followersOfFields(schema: AnySchema, graph: GraphReader, log: LogLike, id: string, fields: readonly string[]): { readonly id: string; readonly fields: readonly string[] }[] {
  const ever = everLinked(log);
  const kindOf = (one: string): string | undefined => graph.getNode(one)?.kind ?? ever.kinds.get(one);
  const out = new Map<string, readonly string[]>();
  const visit = (sourceId: string, read: readonly string[]): void => {
    const kind = kindOf(sourceId);
    if (kind === undefined || read.length === 0) return;
    const source = graph.getNode(sourceId);
    for (const definition of schema.definitions) {
      const derives = (definition as { derives?: DerivesDeclaration }).derives;
      if (derives?.from !== kind) continue;
      const options = { archived: "all" as const };
      const now = source ? (derives.sourceEnd === "to" ? graph.in(source.id, derives.via, options) : graph.out(source.id, derives.via, options)).map((node) => node.id) : [];
      const once = (derives.sourceEnd === "to" ? ever.in : ever.out).get(derives.via)?.get(sourceId) ?? [];
      for (const derivedId of new Set([...now, ...once])) {
        if (out.has(derivedId) || derivedId === id || kindOf(derivedId) !== definition.kind) continue;
        const taken = takenOf(derives, graph, source, graph.getNode(derivedId), read);
        if (taken.length === 0) continue;
        out.set(derivedId, taken);
        visit(derivedId, taken);
      }
    }
  };
  visit(id, fields);
  return [...out].map(([one, taken]) => ({ id: one, fields: taken }));
}

/**
 * WHAT A LOG ALREADY KEEPS AS BUSY, by record: the fields and links (`\u0000<edge>`) said
 * by a change that kept a record so or carried by a checkpoint, and each
 * follower's fields. Read once, for every record asked of (`keptWhole`).
 */
export function keptSaid(log: LogLike): ReadonlyMap<string, ReadonlySet<string>> {
  const said = new Map<string, Set<string>>();
  const note = (id: string, names: readonly string[]): void => {
    let one = said.get(id);
    if (!one) said.set(id, (one = new Set()));
    for (const name of names) one.add(name);
  };
  const { ops, epochs } = busyReadOf(log);
  for (const epoch of epochs) for (const mark of epoch.keptBusy ?? []) note(mark.id, [...mark.fields, ...(mark.edges ?? []).map((edge) => `\u0000${edge}`)]);
  for (const op of ops) {
    if (!keepsBusy(op)) continue;
    const one = op.keptBusy!;
    note(one.id, [...(one.fields ?? []), ...(one.edges ?? []).map((edge) => `\u0000${edge}`)]);
    for (const follower of one.followers ?? []) note(follower.id, follower.fields);
  }
  return said;
}

/** Whether what a log keeps (`keptSaid`) is all of this: a log written before a change said what follows is not, until it is kept so again. */
export function keptWhole(said: ReadonlyMap<string, ReadonlySet<string>>, kept: KeptBusy): boolean {
  const has = (id: string, names: readonly string[]): boolean => names.every((name) => said.get(id)?.has(name));
  return has(kept.id, [...(kept.fields ?? []), ...(kept.edges ?? []).map((edge) => `\u0000${edge}`)]) && (kept.followers ?? []).every((follower) => has(follower.id, follower.fields));
}
