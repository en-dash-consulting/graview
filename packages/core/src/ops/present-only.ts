import { isUnset, UNSET, type Primitive } from "../graph/primitives.js";
import { edgeId, type AnyGraphNode } from "../graph/types.js";
import { actingAs } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import type { Lineage } from "./lineage.js";
import type { Author, Operation } from "./types.js";
import { saysOnlyWhatItServes, withhold, type Latest, type PresentNow, type SeatLens } from "./withheld.js";

/**
 * A LOG AS A SEAT SERVED ONLY THE PRESENT RECEIVES IT (`servesPast`), from
 * the log its sight serves it: each change in its place, saying only what
 * the app says now. A primitive stands where what it wrote is what the
 * record holds now, as the seat is served it — a record added as it is
 * now, a field written to the value it holds now, a link that is there
 * now; a record or a link taken away, and a value since replaced, go. A
 * field's value before a change is the past, and goes, but in a change of
 * the seat's own that the app still holds whole. Any change but such a
 * one is withheld in place (`withhold`): who made it, what it meant and
 * its call are the past too. A seat whose lens has no `present` is served
 * the ops as given.
 */
export function presentOnly(ops: readonly Operation[], lens: SeatLens, latest?: Latest, given?: readonly Operation[]): Operation[] {
  const now = lens.present;
  if (!now) return [...ops];
  // A list that runs to the head says, of each field, link and record, which of its ops wrote it last.
  const last = latest ?? (reachesHead(ops, lens) ? latestIn(ops) : undefined);
  // A batch any op of which the seat made is its own, whoever else wrote in it (a change the app made on its vote).
  const mine = given && new Set(given.flatMap((op) => (now.own(op) ? [op.batch] : [])));
  return ops.map((op, at) => batchApart(presentOp(op, now, lens, last ? { at, latest: last } : undefined), given?.[at], now, mine));
}

/**
 * NOR WHICH SESSION MADE A CHANGE IT DID NOT MAKE: a withheld op is served
 * under its batch said apart (`PresentNow.batchApart`) — the same for every
 * op of one batch, and nothing the seat may tie to a session — judged by
 * `kept`, the op as the store keeps it, whose author it is. The seat's own
 * stand as they are, so it takes its own changes back by the batch it made.
 */
function batchApart(op: Operation, kept: Operation | undefined, now: PresentNow, mine: ReadonlySet<string> | undefined): Operation {
  if (!op.withheld || kept === undefined || kept.withheld || op.batch.startsWith(APART) || now.own(kept) || mine?.has(kept.batch) || now.ownsBatch?.(kept.batch)) return op;
  return { ...op, batch: now.batchApart(op.batch) };
}

/** How a batch said apart begins. */
const APART = "withheld:";

/** The ops' latest writes, read from the start. */
export function latestIn(ops: readonly Operation[]): Latest {
  const latest: Latest = { fields: new Map(), adds: new Map(), edges: new Map() };
  ops.forEach((op, at) => noteLatest(latest, op, at));
  return latest;
}

/** One op read into `latest` at `at`: the places in the list it takes the last write of, which the ops there had before. */
export function noteLatest(latest: Latest, op: Operation, at: number): Set<number> {
  const was = new Set<number>();
  const take = (map: Map<string, number>, key: string) => {
    const before = map.get(key);
    if (before !== undefined && before !== at) was.add(before);
    map.set(key, at);
  };
  for (const primitive of op.primitives) {
    if (primitive.op === "add-node") take(latest.adds, primitive.node.id);
    else if (primitive.op === "patch-node") for (const field of Object.keys(primitive.after)) take(latest.fields, `${primitive.id}\u0000${field}`);
    else if (primitive.op === "splice-text") take(latest.fields, `${primitive.id}\u0000${primitive.field}`);
    else if ((primitive.op === "add-edge" || primitive.op === "remove-edge") && latest.edges) take(latest.edges, edgeId(primitive.edge));
  }
  return was;
}

/** Whether a list of ops ends at the head of the log its lens judges along, in order: then the last write of each field in it is the log's. */
function reachesHead(ops: readonly Operation[], lens: SeatLens): boolean {
  const length = lens.timeline?.log.length;
  const last = ops.at(-1);
  if (length === undefined || last === undefined || last.seq !== length - 1 || lens.timeline?.around !== undefined) return false;
  return ops.every((op, at) => at === 0 || op.seq === ops[at - 1]!.seq + 1);
}

/** Where an op stands among those it is served with, and which wrote what last there. */
interface Placed {
  readonly at: number;
  readonly latest: Latest;
}

/** One op as a seat served only the present receives it. */
function presentOp(op: Operation, now: PresentNow, lens: SeatLens, placed: Placed | undefined): Operation {
  const own = !op.withheld && now.own(op);
  /*
   * A SUGGESTION STILL WAITING, AND A VOTE ON ONE, CHANGE NOTHING
   * (`suggests`, `vote`): what waits for an answer is the app as it is now,
   * and the tray counts each voter once. Served as its sight serves it, by
   * an author named apart; one answered, taken back or expired is the past.
   */
  if (!op.withheld && op.primitives.length === 0 && (op.suggests !== undefined || op.vote !== undefined)) {
    const waits = now.waiting(op.suggests !== undefined ? op.id : op.vote!.suggestion);
    if (waits) return peopleApart(own ? op : { ...op, author: now.someone(op.author), batch: now.batchApart(op.batch) }, now, own, op.author);
  }
  let whole = own;
  const primitives: Primitive[] = [];
  for (const primitive of op.primitives) {
    const one = presentPrimitive(primitive, now, placed);
    if (one !== primitive) whole = false;
    if (one) primitives.push(one);
  }
  if (whole) return peopleApart(op, now, own);
  const served = withhold(op, lens, primitives.map((one) => (one.op === "patch-node" && Object.keys(one.before).length > 0 ? { ...one, before: {} } : one)));
  // Nor a record that is not there now, among what it read or wrote.
  const there = (id: string) => now.node(id) !== undefined;
  return saysOnlyWhatItServes({ ...served, reads: served.reads.filter(there), writes: served.writes.filter(there) });
}

/**
 * WHO PROPOSED A CHANGE, AND WHO VOTED FOR IT, AS SUCH A SEAT IS TOLD THEM:
 * as it is told who made a change — the seat itself as it is, anybody else
 * under the name `someone` gives them in this app, never by account or
 * name — its author under the name its author is given. `own` says the op
 * is the seat's own change; `by`, who made it.
 */
export function peopleApart(op: Operation, now: Pick<PresentNow, "someone">, own: boolean, by: Author = op.author): Operation {
  const self = own ? actingAs(op.author as Principal).id : undefined;
  const maker = actingAs(by as Principal).id;
  const apart = (lineage: Lineage | undefined): Lineage | undefined => {
    if (!lineage || (lineage.proposedBy === undefined && lineage.voters === undefined)) return lineage;
    const as = (id: string) => (self !== undefined && id === self ? id : (id === maker ? now.someone(by).id : undefined) ?? now.someone({ kind: "human", id }).id!);
    const { proposedBy, voters, ...rest } = lineage;
    const named = proposedBy === undefined ? undefined : as(proposedBy);
    const said = voters?.map(as);
    if (named === proposedBy && (said === undefined || said.every((one, at) => one === voters![at]))) return lineage;
    // The words a proposal is kept with by default name its proposer: said with nobody's name.
    const basis = named !== proposedBy && rest.basis.startsWith("Proposed by ") ? "Proposed" : rest.basis;
    return { ...rest, basis, ...(named !== undefined ? { proposedBy: named } : {}), ...(said !== undefined ? { voters: said } : {}) };
  };
  const lineage = apart(op.lineage);
  const undone = apart(op.undoneLineage);
  if (lineage === op.lineage && undone === op.undoneLineage) return op;
  return { ...op, ...(lineage !== undefined ? { lineage } : {}), ...(undone !== undefined ? { undoneLineage: undone } : {}) };
}

/**
 * A primitive as a seat served only the present receives it: itself, where
 * it says only what is there now; for part of a text, the text it put in
 * where it took nothing out, else the field as it is now; or nothing. Where
 * the op is placed among ops that run to the head (`Placed`), a field's
 * value is served only on the op that wrote it last.
 */
function presentPrimitive(primitive: Primitive, now: PresentNow, placed: Placed | undefined): Primitive | undefined {
  const last = (id: string, field: string) => placed === undefined || placed.latest.fields.get(`${id}\u0000${field}`) === placed.at;
  switch (primitive.op) {
    case "add-node": {
      const node = now.node(primitive.node.id);
      if (!node || (placed && placed.latest.adds.get(primitive.node.id) !== placed.at)) return undefined;
      // Changed since, it is added as it is now: a page that folds what it is served holds it, as it holds it now.
      if (sameValue(node, primitive.node)) return primitive;
      if (!placed) return { op: "add-node", node: node as AnyGraphNode };
      // Not a field the record was added without that a later change wrote: that change serves it.
      const added: Record<string, unknown> = { ...node };
      for (const field of Object.keys(node)) if (field !== "id" && field !== "kind" && !Object.hasOwn(primitive.node, field) && placed.latest.fields.get(`${primitive.node.id}\u0000${field}`) !== undefined && !last(primitive.node.id, field)) delete added[field];
      return { op: "add-node", node: added as AnyGraphNode };
    }
    case "patch-node": {
      const node = now.node(primitive.id);
      if (!node) return undefined;
      const after: Record<string, unknown> = {};
      let all = true;
      for (const [field, value] of Object.entries(primitive.after)) {
        if (last(primitive.id, field) && sameValue(Object.hasOwn(node, field) ? node[field] : UNSET, value)) after[field] = value;
        else all = false;
      }
      if (Object.keys(after).length === 0) return undefined;
      return all ? primitive : { op: "patch-node", id: primitive.id, before: {}, after };
    }
    case "splice-text": {
      const node = now.node(primitive.id);
      if (!node || !last(primitive.id, primitive.field)) return undefined;
      // Text put in, the last written there: as it is. Text taken out is the past: the field as it is now instead.
      // Not where the record's add is served with it, which adds it with the text as it is now.
      if (placed && primitive.removed === "" && placed.latest.adds.get(primitive.id) === undefined) return primitive;
      return { op: "patch-node", id: primitive.id, before: {}, after: { [primitive.field]: Object.hasOwn(node, primitive.field) ? node[primitive.field] : UNSET } };
    }
    case "add-edge":
      // Placed among ops that run to the head, a link is served only on the op that made it last.
      if (placed?.latest.edges && placed.latest.edges.get(edgeId(primitive.edge)) !== placed.at) return undefined;
      return now.linked(primitive.edge) && now.node(primitive.edge.from) && now.node(primitive.edge.to) ? primitive : undefined;
    case "remove-node":
    case "remove-edge":
      return undefined;
  }
}

/** Whether two values a record holds are the same, read as JSON is: a field left unset is one not there. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (isUnset(a) || isUnset(b)) return isUnset(a) && isUnset(b);
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((one, at) => sameValue(one, (b as unknown[])[at]));
  const keys = Object.keys(a).filter((key) => (a as Record<string, unknown>)[key] !== undefined);
  const others = Object.keys(b).filter((key) => (b as Record<string, unknown>)[key] !== undefined);
  return keys.length === others.length && keys.every((key) => Object.hasOwn(b, key) && sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

