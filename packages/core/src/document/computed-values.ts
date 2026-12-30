import type { AnyGraphNode, GraphReader } from "../graph/types.js";
import type { AnySchema } from "../schema/schema.js";
import { labelOf } from "../schema/define-node.js";
import { computedOf } from "./computed.js";
import { evaluateExpr, ExprEvalError, GRAPH_FACTS, NodeSet, unreadSaid, type KindShape, type UnreadLink, type Value } from "./expr/evaluate.js";
import { linkedReaderOf, type LinkedReader } from "../schema/linked.js";
import { appLocaleFor, dayZoneFor, isoToday, localeFor, zoneFor } from "../days.js";
import { shapesOfSchema } from "./rules.js";
import { computedReachOver, computedSaysOver, type ComputedReach } from "./computed-reach.js";

/*
 * A RECORD'S COMPUTED VALUES, READ (FR-83).
 *
 * WHAT A SEAT IS SERVED IS WORKED OUT FROM WHAT IT MAY SEE. A computed
 * value is never stored and never travels in the op log: it is evaluated
 * on demand, over the graph the reader is handed. A seat reads through
 * `store.seenBy(principal)`, whose graph holds only the records that seat
 * may see, so a hidden record adds nothing to a sum, wins no sort and is
 * never the record a value names — a partner who may not see the client is
 * served a package's price before the client's discount, and never learns
 * the discount from it. Hand this the seat's graph, never the store's.
 */

export interface ComputedRecord {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
}

/** A computed value as plain data: a record as its id, kind and name; a set as a list of them. */
export type PlainComputed = string | number | boolean | null | ComputedRecord | readonly PlainComputed[];

export interface ComputedValues {
  /** Each computed field that could be worked out, by name. */
  readonly values: Readonly<Record<string, PlainComputed>>;
  /** Each that could not, and the sentence that says why — a cycle, a mistake, or its budget spent. */
  readonly refused: Readonly<Record<string, string>>;
}

const SHAPES = new WeakMap<object, Map<string, KindShape>>();
/** What every kind of a schema holds, read once per schema. */
export function shapesFor(schema: AnySchema): Map<string, KindShape> {
  let shapes = SHAPES.get(schema);
  if (!shapes) SHAPES.set(schema, (shapes = shapesOfSchema(schema)));
  return shapes;
}

/**
 * Every computed field of one record, worked out over `graph` — the graph
 * of the seat it is for. Each field has its own budget (`budget`, else the
 * language's default); one that cannot be worked out is `refused`, not thrown.
 */
export function computedValues(
  schema: AnySchema,
  graph: GraphReader,
  /** The record; `null`, the whole graph, whose computed values are its facts (`factValues`). */
  node: AnyGraphNode | null,
  options: ComputedOptions = {},
): ComputedValues {
  // A value that reads text whose whole has not arrived, on this record or any it reaches, is pending, never worked out from its first words (Graview HQ feature:f-page-keeps-its-copy).
  // What the store holds back (`HELD_BACK`, `deferred.ts`), read without importing it.
  const held = (graph as { [HELD]?: { holds(id: string, field: string): boolean } })[HELD];
  return computedOver(schema, graph, node, held ? { ...options, heldText: held } : options);
}

/** What a computed value read from long text that has not arrived says. */
export const STILL_LOADING = "Still loading.";

const HELD = Symbol.for("@graview/core:held-back");

function computedOver(schema: AnySchema, graph: GraphReader, node: AnyGraphNode | null, options: ComputedOptions): ComputedValues {
  const kinds = shapesFor(schema);
  const own = kinds.get(node ? node.kind : GRAPH_FACTS)?.computed;
  if (!own || own.size === 0) return { values: {}, refused: {} };
  if (readsTheTimeOfDay(schema, kinds)) return workOut(schema, kinds, graph, node, options);
  /*
   * WORKED OUT ONCE FOR EACH STATE OF WHAT IT READ (HQ
   * feature:f-large-app-lists-and-views-quick). A list sorted by a computed
   * field, its rows, a worker view handed every record and a record's page
   * each asked every record's computed values again on every change: on an
   * app of some 2,000 records, a lease renewed by somebody else cost an open
   * page most of its main thread in this one function. So what a record's
   * values were worked out from is kept beside them — the record itself, and
   * each walk and sweep the evaluation made, with the records each answered
   * — and they are worked out again only once one of those answers differs
   * (records are replaced, never changed in place, when written). A
   * walk the recorder does not know (who a seat is said as, another app's
   * records through a reader) is never kept: worked out fresh each time, as
   * before. Nor is a store whose computed values read the time of day.
   */
  const linked = options.linked ?? linkedReaderOf(graph);
  const key = `${options.today ?? isoToday(options.timeZone)}|${dayZoneFor(options.timeZone) ?? ""}|${zoneFor(options.timeZone) ?? ""}|${options.locale ?? ""}|${localeFor()}|${appLocaleFor(options.locale)}|${options.budget ?? ""}`;
  const kept = keptFor(schema, graph);
  const id = node ? node.id : FACTS_KEY;
  const had = kept.get(id);
  // The graph's revision: a number on the store's own graph, a string on a seat's (its graph's and the store's), absent on a graph that keeps none.
  const given = (graph as { readonly revision?: unknown }).revision;
  const revision = typeof given === "number" || typeof given === "string" ? given : undefined;
  if (had && had.node === node && had.key === key && had.linked === linked && (had.revision !== undefined && had.revision === revision ? (noteKept(graph, had.reads), true) : stillReads(graph, had.reads))) {
    had.revision = revision;
    return { values: { ...had.values }, refused: { ...had.refused } };
  }
  const recorder = recording(graph, linked);
  const answer = workOut(schema, kinds, recorder.graph, node, { ...options, ...(recorder.linked ? { linked: recorder.linked } : {}) });
  if (recorder.untracked()) kept.delete(id);
  // What is kept is handed to every caller after: its sets and the records in them are frozen, so no caller changes another's.
  else kept.set(id, { node, key, linked, reads: recorder.reads, revision, values: frozen(answer.values), refused: answer.refused });
  return { values: { ...answer.values }, refused: { ...answer.refused } };
}

/** A value's sets and the records in them, frozen in place. */
function frozen(values: Record<string, PlainComputed>): Record<string, PlainComputed> {
  const freeze = (value: PlainComputed): void => {
    if (value === null || typeof value !== "object" || Object.isFrozen(value)) return;
    if (Array.isArray(value)) (value as readonly PlainComputed[]).forEach(freeze);
    Object.freeze(value);
  };
  Object.values(values).forEach(freeze);
  return values;
}

/** What a record's computed values are worked out with, beside the graph. */
export interface ComputedOptions {
  readonly budget?: number;
  readonly today?: string;
  /** The app's zone and locale (`brand.timeZone`, `brand.locale`): the clock `today()`, `date()` and `format(…)` read. */
  readonly timeZone?: string | undefined;
  readonly locale?: string | undefined;
  /** How far records are read, as the viewer (FR-171); else the reader registered for the graph. */
  readonly linked?: LinkedReader;
  /** What says which text has not arrived (`computedValues` hands it on from the graph). */
  readonly heldText?: { holds(id: string, field: string): boolean };
}

/** A walk or a sweep one evaluation made, and the records it answered. */
type Read = { readonly by: "out" | "in"; readonly id: string; readonly kind: string | undefined; readonly options: unknown; readonly got: readonly AnyGraphNode[] } | { readonly by: "nodesOfKind"; readonly kind: string; readonly options: unknown; readonly got: readonly AnyGraphNode[] };

interface Kept {
  readonly node: AnyGraphNode | null;
  readonly key: string;
  readonly linked: LinkedReader | undefined;
  readonly reads: readonly Read[];
  /** The graph's revision it was last found to hold at: unmoved, nothing it read can have moved. */
  revision: number | string | undefined;
  readonly values: Readonly<Record<string, PlainComputed>>;
  readonly refused: Readonly<Record<string, string>>;
}

/** The key the graph's own computed values (its facts) are kept under: no record's id. */
const FACTS_KEY = "\u0000facts";
const KEPT = new WeakMap<object, WeakMap<object, Map<string, Kept>>>();
const keptFor = (schema: AnySchema, graph: GraphReader): Map<string, Kept> => {
  let bySchema = KEPT.get(schema);
  if (!bySchema) KEPT.set(schema, (bySchema = new WeakMap()));
  let kept = bySchema.get(graph);
  if (!kept) bySchema.set(graph, (kept = new Map()));
  return kept;
};

/** What a graph that watches its reads (`Graph.noteReads`) is told a kept answer read: each walk walked again, as the graph tells it, and each sweep's kind. */
interface ReadsNoted {
  readonly readsWatched?: boolean;
  noteReads?(ids: Iterable<string>, kinds?: Iterable<string>): void;
}
function noteKept(graph: GraphReader, reads: readonly Read[]): void {
  const noted = graph as unknown as ReadsNoted;
  if (!noted.readsWatched || !noted.noteReads) return;
  const kinds: string[] = [];
  for (const read of reads) {
    if (read.by === "nodesOfKind") kinds.push(read.kind);
    else graph[read.by](read.id, read.kind, read.options as never);
  }
  noted.noteReads([], kinds);
}

/** Whether each walk and sweep answers now what it answered then: the same records, in the same order. */
const stillReads = (graph: GraphReader, reads: readonly Read[]): boolean =>
  reads.every((read) => {
    const now = read.by === "nodesOfKind" ? swept(graph, read.kind, read.options) : graph[read.by](read.id, read.kind, read.options as never);
    return now.length === read.got.length && now.every((one, at) => one === read.got[at]);
  });

/*
 * A SWEEP, ONCE FOR EACH REVISION. Every record of a kind whose values sweep
 * another (`all('feature')`) would otherwise keep a list of its own of the
 * same records, and check it by sweeping again: a thousand records, a
 * thousand lists and a thousand sweeps. On a graph that keeps a revision,
 * the sweep is made once for each and shared; on one that keeps none, made
 * each time, as before.
 */
const SWEPT = new WeakMap<object, { readonly revision: number | string; readonly kinds: Map<string, readonly AnyGraphNode[]> }>();
function swept(graph: GraphReader, kind: string, options: unknown): readonly AnyGraphNode[] {
  const given = (graph as { readonly revision?: unknown }).revision;
  if (typeof given !== "number" && typeof given !== "string") return graph.nodesOfKind(kind as never, options as never);
  let held = SWEPT.get(graph);
  if (!held || held.revision !== given) SWEPT.set(graph, (held = { revision: given, kinds: new Map() }));
  const key = `${kind}\u0000${options === undefined ? "" : JSON.stringify(options)}`;
  let got = held.kinds.get(key);
  if (!got) held.kinds.set(key, (got = graph.nodesOfKind(kind as never, options as never)));
  else (graph as unknown as ReadsNoted).noteReads?.([], [kind]);
  return got;
}

/**
 * THE GRAPH AS ONE EVALUATION READS IT, RECORDED: its walks (`out`, `in`)
 * and sweeps (`nodesOfKind`) answered and kept. Anything else read of it —
 * a seat said as its person, a property this does not know — and any read
 * through another app's reader leaves the evaluation untracked.
 */
function recording(graph: GraphReader, linked: LinkedReader | undefined): { readonly graph: GraphReader; readonly linked: LinkedReader | undefined; readonly reads: Read[]; untracked(): boolean } {
  const reads: Read[] = [];
  let untracked = false;
  const walk = (by: "out" | "in") => (id: string, kind?: string, options?: unknown) => {
    const got = graph[by](id, kind, options as never);
    reads.push({ by, id, kind, options, got });
    return got;
  };
  const known: Record<string, unknown> = {
    out: walk("out"),
    in: walk("in"),
    nodesOfKind: (kind: string, options?: unknown) => {
      const got = swept(graph, kind, options);
      reads.push({ by: "nodesOfKind", kind, options, got });
      return got;
    },
  };
  const recorded = new Proxy(graph, {
    get(target, prop) {
      if (typeof prop === "string" && Object.hasOwn(known, prop)) return known[prop];
      untracked = true;
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  return {
    graph: recorded,
    // Read as the reader reads, a record or a walk from one: either leaves the evaluation untracked.
    linked: linked
      ? Object.assign(
          (ref: Parameters<LinkedReader>[0]) => {
            untracked = true;
            return linked(ref);
          },
          linked.walk
            ? {
                walk: (walk: Parameters<NonNullable<LinkedReader["walk"]>>[0]) => {
                  untracked = true;
                  return linked.walk!(walk);
                },
              }
            : {},
        )
      : undefined,
    reads,
    untracked: () => untracked,
  };
}

/** Whether any computed value of the schema reads the time of day (`now()`): those are worked out fresh every time. */
const TIME_OF_DAY = new WeakMap<object, boolean>();
const readsTheTimeOfDay = (schema: AnySchema, kinds: Map<string, KindShape>): boolean => {
  let reads = TIME_OF_DAY.get(schema);
  if (reads === undefined) TIME_OF_DAY.set(schema, (reads = [...kinds.values()].some((shape) => [...(shape.computed?.values() ?? [])].some(callsNow))));
  return reads;
};
const callsNow = (value: unknown): boolean => typeof value === "object" && value !== null && (((value as { t?: unknown }).t === "call" && (value as { fn?: unknown }).fn === "now") || Object.values(value).some(callsNow));

/** Every computed field of one record, worked out now. */
function workOut(schema: AnySchema, kinds: Map<string, KindShape>, graph: GraphReader, node: AnyGraphNode | null, options: ComputedOptions): ComputedValues {
  const values: Record<string, PlainComputed> = {};
  const refused: Record<string, string> = {};
  const plain = (value: Value): PlainComputed => {
    if (value instanceof NodeSet) return value.nodes.map((n) => plain(n));
    if (Array.isArray(value)) return value.map((v) => plain(v as Value));
    if (value !== null && typeof value === "object") {
      const record = value as AnyGraphNode;
      return { id: record.id, kind: record.kind, label: labelOf(schema.tryDefinition(record.kind), record) };
    }
    return value as PlainComputed;
  };
  for (const [name, expr] of kinds.get(node ? node.kind : GRAPH_FACTS)?.computed ?? []) {
    try {
      const unread: UnreadLink[] = [];
      let pending = false;
      const value = evaluateExpr(expr, { graph, subject: node, kinds, ...(options.today ? { today: options.today } : {}), ...(options.timeZone ? { timeZone: options.timeZone } : {}), ...(options.locale ? { locale: options.locale } : {}), ...(options.budget ? { budget: options.budget } : {}), ...(options.linked ? { linked: options.linked } : {}), onUnread: (u) => unread.push(u), ...(options.heldText ? { heldText: options.heldText, onHeld: () => void (pending = true) } : {}) });
      if (pending) {
        refused[name] = STILL_LOADING;
        continue;
      }
      /*
       * A VALUE READ THROUGH A LINK THAT COULD NOT BE READ (FR-171) is said,
       * not guessed: nothing it could have been is shown, and why — the
       * viewer may not open the far app, or it is not read yet.
       */
      if (unread.length > 0 && (value === null || (value instanceof NodeSet && value.nodes.length === 0))) refused[name] = unreadSaid(unread[0]!);
      else values[name] = plain(value);
    } catch (e) {
      if (!(e instanceof ExprEvalError)) throw e;
      refused[name] = e.sentence;
    }
  }
  return { values, refused };
}

/**
 * A record with its computed values beside its stored ones, as words a
 * surface shows (a record as its name, a set as their names) — for the
 * facts a page or an agent reads, never for a write.
 */
export function withComputed(schema: AnySchema, graph: GraphReader, node: AnyGraphNode, options: Parameters<typeof computedValues>[3] = {}): AnyGraphNode {
  const { values } = computedValues(schema, graph, node, options);
  if (Object.keys(values).length === 0) return node;
  const said = (v: PlainComputed): unknown => (Array.isArray(v) ? v.map(said) : v !== null && typeof v === "object" ? (v as ComputedRecord).label : v);
  return { ...node, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, said(v)])) } as AnyGraphNode;
}

/** The names of a kind's computed fields, in declaration order. */
export function computedNames(schema: AnySchema, kind: string): readonly string[] {
  return [...computedOf(schema.tryDefinition(kind) as Parameters<typeof computedOf>[0]).keys()];
}

/** What the computed values of `kinds` may read, through every kind they reach (`computedReachOver`), over the schema's own shapes; `undefined` where that cannot be told (HQ feature:f-hq-feels-laggy). */
export const computedReach = (schema: AnySchema, kinds: Iterable<string>): ComputedReach | undefined => computedReachOver(schema, shapesFor(schema), kinds);

/** Every name one computed value of a kind says, the fields it is worked out from among them (`computedSaysOver`); `undefined` where that cannot be told. */
export const computedSays = (schema: AnySchema, kind: string, name: string): ReadonlySet<string> | undefined => computedSaysOver(shapesFor(schema), kind, name);
