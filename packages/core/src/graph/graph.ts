import { humanizeField, labelOf } from "../schema/define-node.js";
import { checksMoment, momentFromBefore } from "../moment-from-before.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import type { HostHeld } from "./host-held.js";
import type { Principal } from "../permissions/types.js";
import type { ServedHeld } from "../served-touches.js";
import { SchemaError } from "../schema/schema.js";
import { assertKnownValues, unknownPrimitive } from "../format-error.js";
import { applySplice } from "../text/splice.js";
import { isArchived, MARKS, PERSON_SEAT, personSeatOf, type ArchivedOption } from "./archived.js";
import { changedFields, diffSnapshots, EMPTY_DIFF, type GraphDiff, type NodeChange } from "./diff.js";
import { edgeFieldsProblem } from "./edge-fields.js";
import { isUnset, writesOf, type Primitive } from "./primitives.js";
import { CREATED_AT, CREATED_BY, isInstant, isMigration, isTouchedField, lastOf, madeOf, makingIn, TOUCHED_FIELDS, touchedOf, touchOf, UPDATED_AT, UPDATED_BY, withTouches, type Touch, type Touched } from "./touched.js";

/** An op as a graph stamps it (`touched.ts`). */
type TouchingOp = { readonly id?: string; readonly primitives: readonly Primitive[]; readonly writes?: readonly string[]; readonly at: string; readonly author: Author; readonly undoes?: string; readonly withheld?: true; readonly stamps?: false };
import type { Author } from "../ops/types.js";
import { edgeId, type AnyGraphNode, type GraphEdge, type GraphNodeBase, type GraphReader, type GraphSnapshot } from "./types.js";
import { knownAcrossCopies } from "../across-copies.js";
import { uniqueKeyOf } from "../unique.js";

export interface GraphOptions {
  /**
   * Hold every WRITE to the declaration: a node added or patched must fit
   * its kind, an edge must be declared between its ends. What is LOADED is
   * held as it is (FR-28): a graph opens over records an older declaration
   * wrote, and `validateGraph` says what no longer fits.
   */
  readonly validate?: boolean;
}

export interface ApplyPrimitivesOptions {
  /**
   * The primitives put back what was there — an undo, or history folded
   * again — rather than write something new. Records are then held as they
   * are, as a load holds them: an undo of a repair puts back the misfit it
   * repaired. A node still has to be there to be patched or removed.
   */
  readonly restoring?: boolean;
  /**
   * What is put back goes back WHERE IT STOOD, not at the end: a rollback
   * (`Store.rebase`) undoing ops this graph applied is exact, order and all.
   * An undo is not a rollback — it adds at the end, as a client that loaded
   * after the removal would, so every copy of the graph agrees.
   */
  readonly inPlace?: boolean;
  /**
   * A FIELD A RECORD MAY COME WITHOUT, AS ITS HOST SERVED IT (Graview HQ
   * feature:f-sights-say-a-control-plane): a store that holds what its host
   * served one seat is handed records whose sight kept a field the kind
   * requires. Such a record is added as it came, when every field it fails
   * by is one it does not hold and this says it may lack; a value it does
   * hold is judged as ever.
   */
  readonly mayLack?: (kind: string, field: string) => boolean;
}

export type GraphListener<S extends AnySchema> = (
  diff: GraphDiff<NodeOfSchema<S>>,
) => void;



/**
 * A validator's complaint, said in words.
 *
 * Zod's own `message` is the whole issue list as JSON. Each issue already
 * carries a readable sentence and the path it is about, so the field is
 * named the way the rest of the interface names it and the sentences are
 * joined — nothing else in the object is for a person.
 */
function readably(error: unknown): string {
  const issues = (error as { issues?: readonly { path?: readonly PropertyKey[]; message?: string }[] })
    ?.issues;
  if (!Array.isArray(issues) || issues.length === 0) {
    return error instanceof Error ? error.message : String(error);
  }
  return issues
    .map((issue) => {
      const field = issue.path?.length ? humanizeField(String(issue.path.at(-1))) : null;
      const said = issue.message ?? "is not what the declaration allows";
      return field ? `${field}: ${said}` : said;
    })
    .join("; ");
}

export class GraphError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
  ) {
    super(hint ? `${message}\n  ${hint}` : message);
    this.name = "GraphError";
  }
}

/**
 * WHAT A CHANGE NAMES IS NOT THERE: a record, or an edge, that it would
 * patch, remove or link to (FR-46). Still a `GraphError`, so a caller that
 * caught those before catches this; `refusalOf` reads it as `missing`.
 */
/**
 * WHAT A REMOVAL OF A LINK THAT IS NOT THERE IS REFUSED IN: words, never the
 * link's key (its relation and both ids, NUL-joined), which reached a person
 * and an agent as the refusal of an act. The key stays on the error's `id`.
 */
export const NO_SUCH_LINK = "That link is not there to take away.";

/** What a primitive is judged against (`Graph.judged`): a graph's records, links by key, the links at a record, a link's key by its own id, and the records bound to a seat. */
export interface GraphReading<S extends AnySchema> {
  node(id: string): NodeOfSchema<S> | undefined;
  edge(key: string): GraphEdge | undefined;
  edgesAt(id: string): GraphEdge[];
  linkKey(id: string): string | undefined;
  seated(seat: string): readonly string[];
}

/** What a judged primitive writes. */
export type GraphWrite<S extends AnySchema> =
  | { readonly op: "add-node"; readonly node: NodeOfSchema<S> }
  | { readonly op: "remove-node"; readonly node: NodeOfSchema<S> }
  | { readonly op: "patch-node"; readonly current: NodeOfSchema<S>; readonly next: NodeOfSchema<S>; readonly text?: true }
  | { readonly op: "add-edge"; readonly edge: GraphEdge }
  | { readonly op: "keep-edge" }
  | { readonly op: "remove-edge"; readonly edge: GraphEdge };

/** And a record that is not there, to remove, to change or to link: the same, its id kept on the error's `id`. */
export const NO_SUCH_RECORD = { remove: "That record is not there to remove.", change: "That record is not there to change.", link: "A link names a record that is not there.", mergeInto: "The record to merge into is not there." } as const;

export class MissingRecordError extends GraphError {
  constructor(
    readonly id: string,
    message: string,
  ) {
    super(message);
    this.name = "MissingRecordError";
  }
}


/**
 * What about a node does not fit its kind: undefined when it fits; `""`
 * stands for a failure that names no field. A kind the schema does not
 * have is its `SchemaError`, thrown. What a write is judged by, and what
 * `validateGraph` reads a stored record by.
 */
export function misfit(schema: AnySchema, node: unknown): { readonly fields: ReadonlySet<string>; readonly error: unknown } | undefined {
  try {
    schema.parseNode(node);
    return undefined;
  } catch (error) {
    if (error instanceof SchemaError) throw error;
    const issues = (error as { issues?: readonly { code?: string; path?: readonly PropertyKey[]; keys?: readonly string[] }[] }).issues ?? [];
    const fields = new Set<string>(
      issues.flatMap((issue) =>
        issue.code === "unrecognized_keys" && issue.keys ? [...issue.keys] : typeof issue.path?.[0] === "string" ? [issue.path[0]] : [""],
      ),
    );
    return { fields, error };
  }
}

/** The rank keys: nodes and edges share one ranking, under their own prefixes. */
const NODE = "n\u0000";
const EDGE = "e\u0000";

/**
 * WHAT ONE LIST OF PRIMITIVES WROTE (`applyPrimitives`), each thing as it
 * stood before the list first wrote it: the way back when a primitive is
 * refused, and the diff when none is. It holds what the list touched and
 * nothing else, so a list costs what it writes, not what the graph holds.
 */
interface Journal<N> {
  readonly nodes: Map<string, N | undefined>;
  readonly edges: Map<string, GraphEdge | undefined>;
  readonly linkIds: Map<string, string | undefined>;
  readonly ranks: Map<string, number | undefined>;
  readonly lapsed: Map<string, number | undefined>;
  readonly counts: Map<string, number | undefined>;
  readonly archived: Map<string, boolean>;
  readonly seats: Map<string, readonly string[] | undefined>;
  /** Each change to a record's links in or out, in the order made: undone backwards. A `link` added or taken out, or the record's whole set made or taken out (`set`). */
  readonly indexed: { readonly map: Map<string, Set<string>>; readonly key: string; readonly link?: string; readonly added?: boolean; readonly set?: Set<string> | null }[];
  readonly rank: number;
  readonly reordered: boolean;
  /** A record or link held before was taken out of its map, so the map's order is put back by rank. */
  moved: boolean;
  /** The whole graph was put back from a snapshot while it was open (`restore`): a trial that can say nothing of what it wrote. */
  broken?: boolean;
}

/** A change said the other way round: what taking it back changes. */
function reversed<N extends GraphNodeBase>(diff: GraphDiff<N>): GraphDiff<N> {
  return {
    addedNodes: diff.removedNodes,
    removedNodes: diff.addedNodes,
    changedNodes: diff.changedNodes.map((change) => ({ before: change.after, after: change.before, fields: change.fields })),
    addedEdges: diff.removedEdges,
    removedEdges: diff.addedEdges,
    touched: diff.touched,
  };
}

/** A journal that has written nothing yet, the graph's rank and order as they stand. */
function freshJournal<N>(rank: number, reordered: boolean): Journal<N> {
  return { nodes: new Map(), edges: new Map(), linkIds: new Map(), ranks: new Map(), lapsed: new Map(), counts: new Map(), archived: new Map(), seats: new Map(), indexed: [], rank, reordered, moved: false };
}

/** What an inner list wrote, taken into a journal open around it: what each thing held before the outer one first wrote it stays. */
function mergeJournal<N>(into: Journal<N>, list: Journal<N>): void {
  const first = <K, V>(target: Map<K, V>, from: Map<K, V>) => {
    for (const [key, value] of from) if (!target.has(key)) target.set(key, value);
  };
  first(into.nodes, list.nodes);
  first(into.edges, list.edges);
  first(into.linkIds, list.linkIds);
  first(into.ranks, list.ranks);
  first(into.lapsed, list.lapsed);
  first(into.counts, list.counts);
  first(into.archived, list.archived);
  first(into.seats, list.seats);
  into.indexed.push(...list.indexed);
  if (list.moved) into.moved = true;
}

/**
 * A RUN OF WRITES THE GRAPH CAN TAKE BACK (`Graph.begin`, Graview HQ
 * feature:f-live-write-costs-what-it-touches): every list applied and every
 * record stamped from `begin` on, journaled as one list is, so a store
 * rehearses a change on its own graph and puts it back, or refuses a whole
 * gesture, at the cost of what was written rather than a copy of the graph.
 */
export interface GraphTrial<N extends GraphNodeBase = AnyGraphNode> {
  /** What the run changed, as `applyPrimitives` says one list's change: the records and links it wrote, as they stood and as they stand. */
  diff(): GraphDiff<N>;
  /** Every record the run wrote, stamped or took out, and both ends of every link it made or took out, each with its kind as it was and as it is. */
  written(): GraphWrites;
  /** The graph as it stood at `begin`, order and all, its listeners told what it took back (a quiet run's, nothing). Ends the run. */
  rollBack(): void;
  /** The records and links as they stood at `begin` (their order aside): what a host measures a graph's bytes from once. */
  before(): GraphSnapshot<N>;
  /**
   * What the run changed, row by row, as an adapter saves it
   * (`PersistenceAdapter.saveTouched`): each record it wrote as it stands, in
   * the graph's order; each it took out; each link made and taken out. A
   * record or link taken out and put back stands at the end of the graph
   * now, and is said as both, so a store kept in order stays in it.
   */
  touched(): GraphTouched<N>;
  /** What the run wrote stays. Ends the run. */
  end(): void;
}

/**
 * WHAT A JUDGMENT READ (`Graph.readsOf`): the records it asked for by id
 * (and every record a walk handed it), the kinds it listed, and whether it
 * read the whole graph. A change to none of them leaves what it said as it was.
 */
export interface GraphReads {
  readonly ids: ReadonlySet<string>;
  readonly kinds: ReadonlySet<string>;
  readonly whole: boolean;
}

/** What a run of writes changed, row by row (`GraphTrial.touched`). */
export interface GraphTouched<N extends GraphNodeBase = AnyGraphNode> {
  readonly upserted: readonly N[];
  readonly removed: readonly string[];
  readonly linked: readonly GraphEdge[];
  readonly unlinked: readonly GraphEdge[];
}

/** What a graph tells whoever watches its writes (`Graph.watchWrites`): the records written since it last asked, each with its kind before and after; or that it was replaced whole. */
export interface GraphWrites {
  readonly ids: ReadonlyMap<string, ReadonlySet<string>>;
  readonly whole: boolean;
}

/** One watcher's writes, gathered until it takes them. */
interface Watched {
  ids: Map<string, Set<string>>;
  whole: boolean;
}

/**
 * The framework owns the reactive in-memory graph. Owning it — rather than
 * reading someone else's store — is what makes invariants enforceable and
 * agent attribution free; persistence is a pluggable adapter underneath.
 */
/** No record holds a value (`uniqueHolders`). */
const NO_HOLDERS: ReadonlySet<string> = new Set();

export class Graph<S extends AnySchema> implements GraphReader<NodeOfSchema<S>> {
  private readonly nodes = new Map<string, NodeOfSchema<S>>();
  private readonly edges = new Map<string, GraphEdge>();
  private readonly linkIds = new Map<string, string>();
  private readonly outIndex = new Map<string, Set<string>>();
  private readonly inIndex = new Map<string, Set<string>>();
  /*
   * WHERE EACH THING STANDS. The maps keep insertion order, and that order
   * is the graph's ("as they come"). Each node and edge takes a rank as it
   * goes in; one taken out keeps its rank here a while, so a rollback that
   * puts it back (`inPlace`) puts it back where it stood.
   */
  private rank = 0;
  private readonly ranks = new Map<string, number>();
  private readonly lapsed = new Map<string, number>();
  private reordered = false;
  /*
   * HOW MANY OF EACH KIND, kept as records come and go, so a count follows
   * the change rather than walking the graph: the app bar asks which kinds
   * hold anything on every change (`barPlaces`).
   */
  private readonly counts = new Map<string, number>();
  /* The archived records' ids (FR-173), kept as they come and go, so a read with none archived costs nothing more. */
  private readonly archived = new Set<string>();
  /* Which records of the people kind each seat is bound to (`PERSON_SEAT`), kept as they come and go, so a store judging a seat asks no walk. */
  private readonly seats = new Map<string, Set<string>>();
  /*
   * WHO HOLDS EACH VALUE A KIND'S FIELD IS HELD UNIQUE BY (`unique.ts`),
   * kept for each kind and field once a store first asks (`uniqueHolders`)
   * and then as records come and go, change and are put back, so judging a
   * value reads one entry rather than the kind. The live records only, each
   * under its compare key; a kind's own declaration plays no part, so a
   * changed declaration leaves it true.
   */
  /* Who holds each value of the one host-kept kind and field last asked (`uniqueHolders`), at the revision it was read. */
  private hostedHolding: { readonly at: string; readonly holders: Map<string, Set<string>> } | undefined;
  private readonly holding = new Map<string, { readonly field: string; readonly asWritten: boolean; readonly holders: Map<string, Set<string>> }[]>();
  private readonly listeners = new Set<GraphListener<S>>();
  /* What the list being applied wrote (`Journal`); none outside `applyPrimitives`. */
  private journal: Journal<NodeOfSchema<S>> | undefined;
  /* The runs of writes open (`begin`), innermost last: each list's journal is taken into every one of them. */
  private readonly trials: Journal<NodeOfSchema<S>>[] = [];
  /* How each open run ends when the run it was begun inside ends first (`begin`). */
  private readonly closers = new Map<Journal<NodeOfSchema<S>>, () => void>();
  /* Open runs that tell nobody (`begin({ quiet: true })`): no listener hears a list, no watcher a write. */
  private hushed = 0;
  /* How many times something was put back where it stood among the rest (`orderMoves`). */
  private orderMoved = 0;
  /* Where a rehearsal's revisions are counted from (`begin`): past any a real write reaches. */
  private rehearsed = 2 ** 40;
  /* Who is told which records each write reached (`watchWrites`). */
  private readonly watchers = new Set<Watched>();
  /* What the judgment being made has read (`readsOf`); none outside one. */
  private tracking: { ids: Set<string>; kinds: Set<string>; whole: boolean } | undefined;
  /* Records whose links in or out a put-back in place reached, their order to settle by rank (`settleOrder`). */
  private readonly unsettled: { readonly map: Map<string, Set<string>>; readonly key: string }[] = [];
  private readonly validate: boolean;
  /* The fields a record being applied may come without, for the one call that said so (`mayLack`). */
  private lacking: ((kind: string, field: string) => boolean) | undefined;
  /* How many times anything held here was written: what `revision` says. */
  private written = 0;
  /** The host's records held beside it (`holdFromHost`): a page's alone. */
  private hosted: HostHeld | undefined;
  /** A kind's records the host keeps, less any whose id a record kept here holds: an id names one record, and the one kept here is it. */
  private hostedOfKind(kind: string): readonly unknown[] {
    return this.hosted ? this.hosted.nodesOfKind(kind).filter((node) => !this.nodes.has((node as { readonly id: string }).id)) : [];
  }
  private hostedAt: number | undefined;
  /** What its store holds back of its long text (`Store.isDeferred`): a splice of one of those fields leaves the preview as it is. */
  private heldBack: { holds(id: string, field: string): boolean; spliced(id: string, field: string): void } | undefined;
  /** Said by a store that opened on previews of its long text (Graview HQ feature:f-page-keeps-its-copy); nothing to forget it. */
  holdBackSplices(held: { holds(id: string, field: string): boolean; spliced(id: string, field: string): void } | undefined): void {
    this.heldBack = held;
  }

  constructor(
    readonly schema: S,
    options: GraphOptions = {},
  ) {
    this.validate = options.validate ?? true;
  }

  static from<S extends AnySchema>(
    schema: S,
    snapshot: GraphSnapshot<NodeOfSchema<S>>,
    options: GraphOptions = {},
  ): Graph<S> {
    const graph = new Graph(schema, options);
    // Nobody listens to a graph not yet made, so nothing is compared to say what loading it changed (`load`).
    graph.restore(snapshot);
    return graph;
  }

  /** Replaces the whole graph without emitting a per-node diff storm. */
  load(snapshot: GraphSnapshot<NodeOfSchema<S>>): GraphDiff<NodeOfSchema<S>> {
    const before = this.snapshot();
    /*
     * HELD AS STORED (FR-28). Loading never parses a node into something
     * else — no default filled, no field stripped or coerced — and never
     * refuses one that no longer fits: what was written stays what it was,
     * and `validateGraph` is how a person hears what does not fit.
     */
    this.restore(snapshot);
    const diff = diffSnapshots(before, this.snapshot());
    this.emit(diff);
    return diff;
  }

  // ---------------------------------------------------------------- reads

  getNode(id: string): NodeOfSchema<S> | undefined {
    this.tracking?.ids.add(id);
    return this.nodes.get(id) ?? (this.hosted?.getNode(id) as NodeOfSchema<S> | undefined);
  }

  has(id: string): boolean {
    this.tracking?.ids.add(id);
    return this.nodes.has(id) || this.hosted?.getNode(id) !== undefined;
  }

  /** The live records, unless `archived` asks for others (FR-173). */
  allNodes(options?: ArchivedOption): NodeOfSchema<S>[] {
    if (this.tracking) this.tracking.whole = true;
    const own = this.reach([...this.nodes.values()], options, this.held);
    // The host's records are live: a read of the live, or of all, reaches them.
    return this.hosted && options?.archived !== true ? [...own, ...[...this.hosted.kinds].flatMap((kind) => this.hostedOfKind(kind) as NodeOfSchema<S>[])] : own;
  }

  /** How many records of `kind` it holds, without walking them while none is archived: the live ones, unless `archived` asks for others. */
  count(kind: string, options?: ArchivedOption): number {
    this.tracking?.kinds.add(kind);
    return this.hosted?.kinds.has(kind) || options || this.archived.size ? this.nodesOfKind(kind as never, options).length : (this.counts.get(kind) ?? 0);
  }

  /**
   * HOLD THE RECORDS A HOST KEEPS BESIDE THIS GRAPH (Graview HQ
   * feature:f-host-backed-kinds), or none: a page's, handed the window its
   * seat was served. Every read of a kind it answers for is its; nothing
   * is written here, so the snapshot, the log and what is saved never hold
   * one of them. Its revision moves this graph's.
   */
  holdFromHost(held: HostHeld | undefined): void {
    this.wroteWhole();
    this.hosted = held;
    this.hostedAt = held?.revision;
    this.written += 1;
  }

  /** What holds the host's records beside this graph, if anything does. */
  get heldFromHost(): HostHeld | undefined {
    return this.hosted;
  }

  /** The links between records the read reaches: both ends live, unless `archived` asks for others. */
  allEdges(options?: ArchivedOption): GraphEdge[] {
    if (this.tracking) this.tracking.whole = true;
    return this.reach([...this.edges.values()], options, (edge) => this.archived.has(edge.from) || this.archived.has(edge.to));
  }

  nodesOfKind<K extends NodeOfSchema<S>["kind"]>(
    kind: K,
    options?: ArchivedOption,
  ): Extract<NodeOfSchema<S>, { kind: K }>[] {
    this.tracking?.kinds.add(kind);
    if (this.hosted?.kinds.has(kind)) return options?.archived === true ? [] : (this.hostedOfKind(kind) as Extract<NodeOfSchema<S>, { kind: K }>[]);
    return this.reach([...this.nodes.values()], options, this.held).filter(
      (node): node is Extract<NodeOfSchema<S>, { kind: K }> => node.kind === kind,
    );
  }

  edgesOfKind(kind: string, options?: ArchivedOption): GraphEdge[] {
    return this.allEdges(options).filter((edge) => edge.kind === kind);
  }

  out(id: string, kind?: string, options?: ArchivedOption): NodeOfSchema<S>[] {
    return this.walked(id, this.reach(this.resolve(this.outIndex.get(id), kind, "to"), options, this.held), this.outIndex.get(id), kind, "to");
  }

  in(id: string, kind?: string, options?: ArchivedOption): NodeOfSchema<S>[] {
    return this.walked(id, this.reach(this.resolve(this.inIndex.get(id), kind, "from"), options, this.held), this.inIndex.get(id), kind, "from");
  }

  /**
   * A walk from `id`, told to the judgment being made (`readsOf`): the
   * record walked from, and the far end of every link it walked, were read —
   * the ones it left out too (set aside, held, or not there), whose coming
   * back changes what it reaches.
   */
  private walked(id: string, reached: NodeOfSchema<S>[], links: Set<string> | undefined, kind: string | undefined, end: "from" | "to"): NodeOfSchema<S>[] {
    const tracking = this.tracking;
    if (tracking) {
      tracking.ids.add(id);
      for (const edge of this.edgesFrom(links, kind)) tracking.ids.add(edge[end]);
    }
    return reached;
  }

  neighbors(id: string, options?: ArchivedOption): NodeOfSchema<S>[] {
    const seen = new Map<string, NodeOfSchema<S>>();
    for (const node of [...this.out(id, undefined, options), ...this.in(id, undefined, options)]) seen.set(node.id, node);
    return [...seen.values()];
  }

  /** Whether a record is archived (FR-173). */
  isArchived(id: string): boolean {
    this.tracking?.ids.add(id);
    return this.archived.has(id);
  }

  /**
   * THE RECORD OF THE PEOPLE KIND A SEAT IS BOUND TO (Roadmap
   * f-invite-binds-existing-person): the one whose `PERSON_SEAT` names it.
   * Of several — a graph loaded so, since no change here makes a second —
   * none: an account is never one of two people, and `validateGraph` says
   * so (`person-seat-shared`).
   */
  /**
   * THE PERSON A SEAT IS SAID AS (`touched.ts`): the record it is bound to,
   * or was, where the store that holds this graph has said whom each seat
   * was ever bound to (`everBound`); a graph alone knows the bindings it
   * holds now.
   */
  personSaidFor(seat: string): string | undefined {
    const person = this.personBoundTo(seat) ?? this.everBound?.().get(seat);
    if (person !== undefined) return person;
    // An account's profile where the account is somebody's record, or an account one of whose profiles is: nobody to be said (`touchesRebound`).
    const bound = this.everBound?.();
    if (!bound) return undefined;
    const [account, profile] = seat.split("~");
    return (profile !== undefined ? bound.has(account!) : [...bound.keys()].some((one) => one.startsWith(`${seat}~`))) ? "someone" : undefined;
  }

  /** Whom each seat was ever bound to, as the store that holds this graph reads its log: set by that store. */
  everBound?: () => ReadonlyMap<string, string>;

  /** Whether the store this graph is the state of was told by its server that its seat is told a record's four (`markServed`): set by the store; unsaid, nothing was said. */
  servedTold?: () => boolean | undefined;

  /** The roles its server said a seat holds in the records it served, where this graph holds none of the memberships (`servedHeld`): set by the store, answered for the seat it was served to alone. */
  heldServed?: (principal: Principal) => readonly ServedHeld[] | undefined;

  /** Whether what judges on this graph is told when each record was made and touched: false only where its server said its seat is not. */
  get toldTouches(): boolean | undefined {
    return this.servedTold?.();
  }

  personBoundTo(seat: string): string | undefined {
    if (this.tracking) this.tracking.whole = true;
    const ids = this.seats.get(seat);
    return ids?.size === 1 ? ids.values().next().value : undefined;
  }

  /** Whether any record of the people kind is bound to a seat. */
  hasPersonSeats(): boolean {
    if (this.tracking) this.tracking.whole = true;
    return this.seats.size > 0;
  }

  /**
   * A RECORD COMING BACK BOUND TO A SEAT ANOTHER ALREADY IS — an undo
   * putting back a person removed after another was bound — comes back
   * unbound: two records never share one account.
   */
  private oneSeat<N extends { readonly id: string; readonly kind: string }>(node: N, at: GraphReading<S> = this.reading): N {
    const seat = personSeatOf(node);
    const ids = seat === undefined ? undefined : at.seated(seat);
    if (!ids || ids.every((id) => id === node.id) || !(this.schema.tryDefinition(node.kind) as { readonly people?: boolean } | undefined)?.people) return node;
    const { [PERSON_SEAT]: _seat, ...rest } = node as N & Record<string, unknown>;
    return rest as unknown as N;
  }

  /** Edges leaving `id`, optionally of one kind — every one, whatever is at its far end. */
  outEdges(id: string, kind?: string): GraphEdge[] {
    this.tracking?.ids.add(id);
    return this.edgesFrom(this.outIndex.get(id), kind);
  }

  /** Edges arriving at `id`, optionally of one kind — every one, whatever is at its far end. */
  inEdges(id: string, kind?: string): GraphEdge[] {
    this.tracking?.ids.add(id);
    return this.edgesFrom(this.inIndex.get(id), kind);
  }

  /** The link that carries this id of its own (reserved, `EDGE_FIELDS`), if one does. */
  linkById(id: string): GraphEdge | undefined {
    if (this.tracking) this.tracking.whole = true;
    return this.edges.get(this.linkIds.get(id)!);
  }

  /** Everything it holds, archived records and their links with the rest: what is stored. */
  snapshot(): GraphSnapshot<NodeOfSchema<S>> {
    if (this.tracking) this.tracking.whole = true;
    return { nodes: [...this.nodes.values()], edges: [...this.edges.values()] };
  }

  /** Everything it holds, archived or not. */
  get size(): { nodes: number; edges: number } {
    if (this.tracking) this.tracking.whole = true;
    return { nodes: this.nodes.size, edges: this.edges.size };
  }

  // ------------------------------------------------------------- writes

  /**
   * Applies primitives as one batch and emits a single diff. Nothing outside
   * the op log should call this directly — attribution lives in the log.
   */
  applyPrimitives(primitives: readonly Primitive[], options: ApplyPrimitivesOptions = {}): GraphDiff<NodeOfSchema<S>> {
    /*
     * ALL OR NOTHING. A primitive that fails used to leave the ones before
     * it applied, so a host rehearsed every repair and migration on a copy
     * before trusting it (FR-26). What the list wrote is the way back: on
     * any failure the graph is put back as it was, order, counts and seats
     * with it, nobody is told anything changed, and the error goes on up.
     */
    // Counted whatever the diff says: a link put back with other data, or a field under a touch's name cleared, is a write a diff does not name.
    if (primitives.length > 0) this.written++;
    this.lacking = options.mayLack;
    const journal = freshJournal<NodeOfSchema<S>>(this.rank, this.reordered);
    this.journal = journal;
    try {
      for (const primitive of primitives) this.applyOne(primitive, options.restoring === true, options.inPlace === true);
    } catch (error) {
      this.journal = undefined;
      this.rollBack(journal);
      throw error;
    } finally {
      this.journal = undefined;
      this.lacking = undefined;
    }
    this.settleOrder();
    for (const run of this.trials) mergeJournal(run, journal);
    /*
     * WHAT CHANGED IS WHAT WAS WRITTEN (the ninth walk, W-197; Graview HQ
     * feature:f-large-apps-framework). The diff compared every record and
     * link before and after; then only those the primitives named, but
     * found in snapshots of the whole graph taken before and after — 438 µs
     * a folded op over 20,000 records, where over 50 it took 9. Now it is
     * the records and links the list wrote, as they stood before and as
     * they stand, in the graph's own order: the order of their ranks.
     */
    const diff = this.diffOf(journal);
    if (this.hushed === 0) this.emit(diff);
    return diff;
  }

  /**
   * A RUN OF WRITES TO TAKE BACK OR KEEP (`GraphTrial`): from here until it
   * ends, every list applied and every record stamped is journaled as one,
   * so it costs what it writes. `quiet`: a rehearsal — no listener hears a
   * list and no watcher a write while it is open, and it is put back.
   */
  begin(options: { readonly quiet?: boolean } = {}): GraphTrial<NodeOfSchema<S>> {
    const journal = freshJournal<NodeOfSchema<S>>(this.rank, this.reordered);
    const quiet = options.quiet === true;
    this.trials.push(journal);
    /*
     * A REHEARSAL KEEPS THE GRAPH'S REVISION (`revision`): put back, it is
     * the graph it was, so what is kept by revision still holds. While it
     * is open its writes are counted in a range no real write reaches, so
     * nothing kept over the rehearsed graph is ever taken for the real one.
     */
    const wasWritten = this.written;
    if (quiet && this.hushed++ === 0) this.written = this.rehearsed;
    let open = true;
    const close = () => {
      if (!open) throw new GraphError("This run of writes has ended already.");
      if (!this.trials.includes(journal)) throw new GraphError("This run of writes was ended by the run it was begun inside.");
      /*
       * A RUN BEGUN INSIDE THIS ONE AND LEFT OPEN (a refusal thrown past
       * whoever began it) ends with it: kept, its writes being this run's
       * too, or put back if it was a rehearsal. A run left open would take
       * in every write after it, for good.
       */
      while (this.trials.at(-1) !== journal) this.closers.get(this.trials.at(-1)!)!();
      open = false;
      this.trials.pop();
      this.closers.delete(journal);
    };
    const trial: GraphTrial<NodeOfSchema<S>> = {
      diff: () => (journal.broken ? (() => { throw new GraphError("This run of writes put the whole graph back, and cannot say what it wrote."); })() : this.diffOf(journal)),
      written: () => {
        const ids = new Map<string, Set<string>>();
        const add = (id: string, kind: string | undefined) => {
          let kinds = ids.get(id);
          if (!kinds) ids.set(id, (kinds = new Set()));
          if (kind !== undefined) kinds.add(kind);
        };
        for (const [id, was] of journal.nodes) add(id, was?.kind), add(id, this.nodes.get(id)?.kind);
        for (const [key, was] of journal.edges) {
          for (const edge of [was, this.edges.get(key)]) if (edge) for (const end of [edge.from, edge.to]) add(end, (this.nodes.get(end) ?? journal.nodes.get(end))?.kind);
        }
        return { ids, whole: journal.broken === true };
      },
      rollBack: () => {
        close();
        try {
          if (journal.broken) throw new GraphError("This run of writes put the whole graph back, and cannot be taken back itself.");
          const ahead = quiet ? undefined : this.diffOf(journal);
          // What it takes back, the runs it was inside are told of as writes of theirs: each list it took in is theirs already.
          this.rollBack(journal, this.trials);
          // Its listeners heard each list as it landed, and hear it taken back, as a graph put back whole was heard (`load`).
          if (ahead) this.emit(reversed(ahead));
        } finally {
          if (quiet) this.hear(wasWritten, !journal.broken);
        }
      },
      touched: () => {
        const rank = (key: string) => (journal.ranks.has(key) ? journal.ranks.get(key) : this.ranks.get(key));
        const upserted: NodeOfSchema<S>[] = [];
        const removed: string[] = [];
        for (const [id, was] of journal.nodes) {
          const now = this.nodes.get(id);
          if (now === undefined) {
            if (was !== undefined) removed.push(id);
            continue;
          }
          const moved = was !== undefined && rank(NODE + id) !== this.ranks.get(NODE + id);
          if (moved) removed.push(id);
          if (moved || now !== was) upserted.push(now);
        }
        const linked: GraphEdge[] = [];
        const unlinked: GraphEdge[] = [];
        for (const [key, was] of journal.edges) {
          const now = this.edges.get(key);
          const moved = was !== undefined && now !== undefined && rank(EDGE + key) !== this.ranks.get(EDGE + key);
          // A link that stands where it stood, its data changed, is said as made: an adapter changes it where it stands.
          if (was !== undefined && (now === undefined || moved)) unlinked.push(was);
          if (now !== undefined && (was === undefined || moved || now !== was)) linked.push(now);
        }
        upserted.sort((a, b) => this.ranks.get(NODE + a.id)! - this.ranks.get(NODE + b.id)!);
        linked.sort((a, b) => this.ranks.get(EDGE + edgeId(a))! - this.ranks.get(EDGE + edgeId(b))!);
        return { upserted, removed, linked, unlinked };
      },
      before: () => {
        const nodes = new Map(this.nodes);
        for (const [id, was] of journal.nodes) was === undefined ? nodes.delete(id) : nodes.set(id, was);
        const edges = new Map(this.edges);
        for (const [key, was] of journal.edges) was === undefined ? edges.delete(key) : edges.set(key, was);
        return { nodes: [...nodes.values()], edges: [...edges.values()] };
      },
      end: () => {
        close();
        // A rehearsal kept is a graph written: its revision moves on, past every one it counted.
        if (quiet) {
          this.hear(wasWritten, false);
          // Nobody heard what it kept: whoever watches is told the graph moved whole.
          if (this.hushed === 0) for (const watched of this.watchers) (watched.whole = true), watched.ids.clear();
        }
      },
    };
    this.closers.set(journal, () => (quiet ? trial.rollBack() : trial.end()));
    return trial;
  }

  /**
   * WHAT `judge` READ OF THIS GRAPH (`GraphReads`), with what it answered:
   * every record it asked for or a walk handed it, every kind it listed,
   * and whether it read the whole graph. How a store knows which of its
   * rules' judgments a change reached (Graview HQ
   * feature:f-live-write-costs-what-it-touches).
   */
  readsOf<T>(judge: () => T): { readonly result: T; readonly reads: GraphReads } {
    const outer = this.tracking;
    const tracking = { ids: new Set<string>(), kinds: new Set<string>(), whole: false };
    this.tracking = tracking;
    try {
      return { result: judge(), reads: tracking };
    } finally {
      this.tracking = outer;
      if (outer) {
        for (const id of tracking.ids) outer.ids.add(id);
        for (const kind of tracking.kinds) outer.kinds.add(kind);
        if (tracking.whole) outer.whole = true;
      }
    }
  }

  /**
   * READS ANSWERED FROM A CACHE, SAID AS READ: while `readsOf` watches, a
   * reader that answers from what it kept (a computed value worked out
   * before, a sweep made once a revision) says here what that answer was
   * read from — each record it asked for or a walk handed it, each kind it
   * listed — so a judgment that read through it is judged again when one
   * of them changes. Nothing, while nothing watches.
   */
  noteReads(ids: Iterable<string>, kinds: Iterable<string> = []): void {
    const tracking = this.tracking;
    if (!tracking) return;
    for (const id of ids) tracking.ids.add(id);
    for (const kind of kinds) tracking.kinds.add(kind);
  }

  /**
   * THE LIVE RECORDS OF `kind` WHOSE `field` COMPARES AS `key`
   * (`uniqueKeyOf`), read from what is kept for it (`holding`), and as no
   * judgment's read; none where none does. A kind whose records the host
   * keeps (`holdFromHost`) is read as `nodesOfKind` reads it, once for
   * each revision of the graph (`revision`, which the host's records moving
   * moves): they change without this graph being written.
   */
  uniqueHolders(kind: string, field: string, asWritten: boolean, key: string): ReadonlySet<string> {
    if (this.hosted?.kinds.has(kind)) {
      const at = `${this.revision}\u0000${kind}\u0000${field}\u0000${asWritten}`;
      if (this.hostedHolding?.at !== at) {
        const holders = new Map<string, Set<string>>();
        for (const node of this.hostedOfKind(kind) as NodeOfSchema<S>[]) {
          if (node.kind !== kind || isArchived(node)) continue;
          const held = uniqueKeyOf((node as Record<string, unknown>)[field], asWritten);
          if (held !== undefined) holders.set(held, (holders.get(held) ?? new Set()).add(node.id));
        }
        this.hostedHolding = { at, holders };
      }
      return this.hostedHolding.holders.get(key) ?? NO_HOLDERS;
    }
    let kept = this.holding.get(kind);
    let held = kept?.find((one) => one.field === field && one.asWritten === asWritten);
    if (!held) {
      held = { field, asWritten, holders: new Map() };
      if (!kept) this.holding.set(kind, (kept = []));
      kept.push(held);
      for (const node of this.nodes.values()) if (node.kind === kind) this.holdOne(held, node, true);
    }
    return held.holders.get(key) ?? NO_HOLDERS;
  }

  /** Whether `readsOf` is watching what is read (`noteReads`). */
  get readsWatched(): boolean {
    return this.tracking !== undefined;
  }

  /**
   * TOLD OF EVERY WRITE FROM NOW ON (`GraphWrites`): `take` answers the
   * records written since it was last asked — each with its kind as it was
   * and as it is — or that the graph was put back whole; `stop` ends it.
   * A quiet run's writes, put back, are told to nobody.
   */
  watchWrites(): { take(): GraphWrites; stop(): void } {
    let watched: Watched = { ids: new Map(), whole: false };
    this.watchers.add(watched);
    return {
      take: () => {
        const taken = watched;
        this.watchers.delete(taken);
        watched = { ids: new Map(), whole: false };
        this.watchers.add(watched);
        return taken;
      },
      stop: () => void this.watchers.delete(watched),
    };
  }

  /**
   * HOW MANY TIMES A RECORD OR LINK WAS PUT BACK WHERE IT STOOD among the
   * rest, rather than at the end (`ApplyPrimitivesOptions.inPlace`), or the
   * graph replaced whole: a host that saves only what changed
   * (`GraphTrial.touched`) saves the whole graph once this moves.
   */
  get orderMoves(): number {
    return this.orderMoved;
  }

  /** Where a record stands in the graph's order: a number that sorts as the graph lists them, or undefined for one it does not hold. */
  orderOf(id: string): number | undefined {
    return this.nodes.has(id) ? this.ranks.get(NODE + id) : undefined;
  }

  /** A quiet run ended: heard again once no quiet run is open, its revision as it was where the graph is as it was, else one past it. */
  private hear(wasWritten: number, putBack: boolean): void {
    if (--this.hushed > 0) return;
    this.rehearsed = this.written + 1;
    this.written = putBack ? wasWritten : wasWritten + 1;
  }

  /** A record written, told to every watcher, with its kind. */
  private wrote(id: string, kind: string | undefined): void {
    if (this.hushed > 0 || this.watchers.size === 0) return;
    for (const watched of this.watchers) {
      if (watched.whole) continue;
      let kinds = watched.ids.get(id);
      if (!kinds) watched.ids.set(id, (kinds = new Set()));
      if (kind !== undefined) kinds.add(kind);
    }
  }

  /** The graph replaced whole, told to every watcher; a run open around it can no longer say what it wrote. */
  private wroteWhole(): void {
    for (const run of this.trials) run.broken = true;
    if (this.hushed > 0) return;
    for (const watched of this.watchers) {
      watched.whole = true;
      watched.ids.clear();
    }
  }

  /** The diff of what a list wrote, as comparing the graph before and after it would say it (`diffSnapshots`). */
  private diffOf(journal: Journal<NodeOfSchema<S>>): GraphDiff<NodeOfSchema<S>> {
    if (journal.nodes.size === 0 && journal.edges.size === 0) return EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>;
    const wasRank = (key: string) => (journal.ranks.has(key) ? journal.ranks.get(key)! : this.ranks.get(key)!);
    const byRank = <T>(rank: (one: T) => number) => (a: T, b: T) => rank(a) - rank(b);
    const addedNodes: NodeOfSchema<S>[] = [];
    const removedNodes: NodeOfSchema<S>[] = [];
    const changed: NodeChange<NodeOfSchema<S>>[] = [];
    for (const [id, was] of journal.nodes) {
      const now = this.nodes.get(id);
      if (was === undefined) {
        if (now !== undefined) addedNodes.push(now);
      } else if (now === undefined) removedNodes.push(was);
      else if (now !== was) {
        const fields = changedFields(was, now);
        if (fields.length > 0) changed.push({ before: was, after: now, fields });
      }
    }
    const addedEdges: GraphEdge[] = [];
    const removedEdges: GraphEdge[] = [];
    for (const [key, was] of journal.edges) {
      const now = this.edges.get(key);
      if (was === undefined && now !== undefined) addedEdges.push(now);
      else if (was !== undefined && now === undefined) removedEdges.push(was);
    }
    addedNodes.sort(byRank((node) => this.ranks.get(NODE + node.id)!));
    removedNodes.sort(byRank((node) => wasRank(NODE + node.id)));
    changed.sort(byRank((change) => wasRank(NODE + change.before.id)));
    addedEdges.sort(byRank((edge) => this.ranks.get(EDGE + edgeId(edge))!));
    removedEdges.sort(byRank((edge) => wasRank(EDGE + edgeId(edge))));
    const touched = new Set<string>();
    for (const node of addedNodes) touched.add(node.id);
    for (const node of removedNodes) touched.add(node.id);
    for (const change of changed) touched.add(change.after.id);
    for (const edge of [...addedEdges, ...removedEdges]) touched.add(edge.from), touched.add(edge.to);
    return { addedNodes, removedNodes, changedNodes: changed, addedEdges, removedEdges, touched: [...touched].sort() };
  }

  /**
   * THE GRAPH PUT BACK AS IT STOOD BEFORE A REFUSED LIST, from what the list
   * wrote: each record, link, rank, count, archived mark and seat as it was,
   * the links at each record undone in reverse, and — where something held
   * before was taken out and so went back at the end of its map — the maps
   * and those records' links in rank order again, which is the order they
   * stood in. Silent; counted as a write, as putting the whole graph back was.
   * Only the order of what was taken out a while ago (`lapsed`) is not kept:
   * a rank put back goes to its end, so the cap may forget another first.
   */
  private rollBack(journal: Journal<NodeOfSchema<S>>, outer: readonly Journal<NodeOfSchema<S>>[] = []): void {
    this.written++;
    // A link put back or taken out again is a change to the links at a record, which a run open around this one takes back in turn.
    const told = (entry: Journal<NodeOfSchema<S>>["indexed"][number]) => {
      for (const run of outer) run.indexed.push(entry);
    };
    // What it puts back was written too, as it stands and as it will.
    for (const [id, was] of journal.nodes) this.wrote(id, was?.kind), this.wrote(id, this.nodes.get(id)?.kind);
    for (const [key, was] of journal.edges) {
      for (const edge of [was, this.edges.get(key)]) if (edge) for (const end of [edge.from, edge.to]) this.wrote(end, (this.nodes.get(end) ?? journal.nodes.get(end))?.kind);
    }
    const put = <K, V>(into: Map<K, V>, kept: Map<K, V | undefined>) => {
      for (const [key, value] of kept) value === undefined ? into.delete(key) : into.set(key, value);
    };
    for (const [id, was] of journal.nodes) this.hold(this.nodes.get(id), was);
    put(this.nodes, journal.nodes);
    put(this.edges, journal.edges);
    put(this.linkIds, journal.linkIds);
    put(this.ranks, journal.ranks);
    put(this.lapsed, journal.lapsed);
    put(this.counts, journal.counts);
    for (const [id, was] of journal.archived) this.archived[was ? "add" : "delete"](id);
    for (const [seat, ids] of journal.seats) ids === undefined ? this.seats.delete(seat) : this.seats.set(seat, new Set(ids));
    const reordered = new Set<Set<string>>();
    for (let at = journal.indexed.length - 1; at >= 0; at--) {
      const { map, key, link, added, set } = journal.indexed[at]!;
      if (link === undefined) {
        if (set === null) {
          const held = map.get(key);
          map.delete(key);
          if (held) told({ map, key, set: held });
        } else {
          map.set(key, set!);
          told({ map, key, set: null });
        }
      } else if (added) {
        if (map.get(key)!.delete(link)) told({ map, key, link, added: false });
      } else {
        const into = map.get(key)!;
        if (!into.has(link)) told({ map, key, link, added: true });
        into.add(link);
        reordered.add(into);
      }
    }
    for (const into of reordered) {
      const links = [...into].sort((a, b) => this.ranks.get(EDGE + a)! - this.ranks.get(EDGE + b)!);
      into.clear();
      for (const link of links) into.add(link);
    }
    this.rank = journal.rank;
    this.reordered = journal.reordered;
    this.unsettled.length = 0;
    if (journal.moved) this.inRankOrder();
  }

  /** Applies primitives to a throwaway copy — used for previewing a diff. */
  preview(primitives: readonly Primitive[], options: ApplyPrimitivesOptions = {}): GraphDiff<NodeOfSchema<S>> {
    const copy = Graph.from(this.schema, this.snapshot(), { validate: this.validate });
    return copy.applyPrimitives(primitives, options);
  }

  /**
   * THE RECORDS AN OP WROTE, STAMPED WITH ITS TIME AND AUTHOR (`touched.ts`):
   * `updatedAt` and `updatedBy` on each record it added, patched, or linked
   * or unlinked at either end; `createdAt` and `createdBy` as `makingIn`
   * says. Called as the op lands, after its primitives: silent, since what
   * it changed was said by their diff, and a touch alone is no change
   * (`diffSnapshots`). An op served to a seat that is told none of them
   * (`stamps: false`) takes them off what it wrote instead.
   */
  touch(op: TouchingOp): void {
    // What it wrote, as its primitives say and as it says: a binding served without the mark it set still wrote the person.
    const ids = new Set([...op.primitives.flatMap(writesOf), ...(op.writes ?? [])]);
    if (ids.size === 0) return;
    // What each record said before, for a while, so an op taken back in place (`untouch`) puts it back exactly; a record the op removed comes back as its removal carried it.
    if (op.id !== undefined) {
      this.priors.set(op.id, new Map([...ids].flatMap((id) => (this.nodes.has(id) ? [[id, touchedOf(this.nodes.get(id))] as const] : []))));
      if (this.priors.size > 4096) this.priors.delete(this.priors.keys().next().value!);
    }
    if (op.stamps === false) {
      for (const id of ids) this.stampAs(id, {});
      return;
    }
    const touch = touchOf(op);
    const making = makingIn(op);
    // A migration reshapes records and touches none: what it makes again keeps its making, and when each was last touched stands.
    if (isMigration(op.author)) {
      for (const [id, made] of making) if (made) this.stampAs(id, { ...made, ...lastOf(this.nodes.get(id)) });
      return;
    }
    for (const id of ids) this.stamp(id, touch, making.get(id));
  }

  /** What each record an op touched said before it, kept for the recent ops (`touch`). */
  private readonly priors = new Map<string, ReadonlyMap<string, Touched>>();

  /**
   * AN OP TAKEN BACK IN PLACE (`Store.rebase`), its touch with it: each
   * record it touched says again what it said before the op, where the
   * graph still remembers that; the ids it could not say so of are returned.
   */
  untouch(op: { readonly id: string; readonly primitives: readonly Primitive[] }): readonly string[] {
    const prior = this.priors.get(op.id);
    const ids = [...new Set(op.primitives.flatMap(writesOf))];
    if (!prior) return ids;
    for (const [id, said] of prior) this.stampAs(id, said);
    // A record the op removed is back as its removal carried it, and that may not have said when it was made: for the log to say.
    return ids.filter((id) => !prior.has(id));
  }

  /**
   * THE RECORDS `ids` STAMPED AGAIN FROM `ops`, after ops were taken back in
   * place (`Store.rebase`): made as the last of `ops` that added each says,
   * and touched by the last that wrote it. A record none of them wrote keeps
   * what it holds.
   */
  retouch(ids: Iterable<string>, ops: readonly TouchingOp[]): void {
    for (const id of ids) {
      if (!this.nodes.has(id)) continue;
      let wrote: TouchingOp | undefined;
      let added: TouchingOp | undefined;
      for (let at = ops.length - 1; at >= 0 && (wrote === undefined || added === undefined); at--) {
        const op = ops[at]!;
        // As `touch` reads an op: what it wrote, as its primitives and it say, and a migration's touching nothing.
        if (wrote === undefined && !isMigration(op.author) && (op.writes?.includes(id) || op.primitives.some((primitive) => writesOf(primitive).includes(id)))) wrote = op;
        if (added === undefined && !isMigration(op.author) && op.primitives.some((primitive) => primitive.op === "add-node" && primitive.node.id === id)) added = op;
      }
      if (added && added.stamps !== false) this.stamp(id, touchOf(added), makingIn(added).get(id));
      if (wrote) {
        if (wrote.stamps === false) this.stampAs(id, {});
        else this.stamp(id, touchOf(wrote), undefined);
      }
    }
  }

  /**
   * A GRAPH STORED BEFORE THE FOUR WERE KEPT, read with what its log still
   * holds: each record that holds no touch is stamped by the ops of `ops`
   * that wrote it, in order — made by the one that added it, where the log
   * still holds that one, and otherwise said to be made at no time at all,
   * never at a time made up. A record no op of `ops` wrote stays as stored.
   * And a record stored saying it was last touched before the last op of
   * `ops` that touched it is touched by that op (`touchedBehind`).
   */
  touchFrom(ops: readonly TouchingOp[]): void {
    const bare = new Set([...this.nodes.keys()].filter((id) => !this.hasTouched(id)));
    // The last op of `ops` that touched each record, for `touchedBehind`: never one served withheld, whose author (a migration's too) is not the seat's to read, nor one that took the record out and left it out.
    const last = new Map<string, TouchingOp>();
    for (const op of ops) {
      if (op.stamps === false || isMigration(op.author)) continue;
      const writes = new Set([...op.primitives.flatMap(writesOf), ...(op.writes ?? [])]);
      if (writes.size === 0) continue;
      if (op.withheld !== true) {
        const added = new Set(op.primitives.flatMap((primitive) => (primitive.op === "add-node" ? [primitive.node.id] : [])));
        const gone = new Set(op.primitives.flatMap((primitive) => (primitive.op === "remove-node" && !added.has(primitive.node.id) ? [primitive.node.id] : [])));
        for (const id of writes) if (gone.has(id)) last.delete(id); else last.set(id, op);
      }
      if (bare.size === 0) continue;
      const touch = touchOf(op);
      const making = makingIn(op);
      for (const id of writes) if (bare.has(id)) this.stamp(id, touch, making.get(id));
    }
    this.touchedBehind(last, bare);
  }

  /**
   * A GRAPH STORED WITHOUT ITS LOG'S TOUCHES, read with that log: a record
   * that says it was last touched before an op of the log that touched it
   * was folded by a host that applied the ops' primitives alone (a refold
   * from a checkpoint and its tail), so it says the time of a change behind
   * the one that touched it last. It is stamped by that op: when, and who
   * where it already says who. Nothing it does not hold is added (a seat
   * may be told when and not who), and its making stands.
   */
  private touchedBehind(last: ReadonlyMap<string, TouchingOp>, bare: ReadonlySet<string>): void {
    for (const [id, op] of last) {
      if (bare.has(id)) continue;
      const node = this.nodes.get(id);
      if (!node) continue;
      const { updatedAt, updatedBy } = touchedOf(node);
      if (updatedAt === undefined || !isInstant(op.at)) continue;
      if (Date.parse(updatedAt) >= Date.parse(op.at)) continue;
      const touch = touchOf(op);
      this.stampAs(id, { ...madeOf(node), [UPDATED_AT]: touch.at, ...(updatedBy !== undefined && touch.by !== undefined ? { [UPDATED_BY]: touch.by } : {}) });
    }
  }

  /**
   * One record stamped: touched now, and — where the op adds it — made now
   * (`null`) or as it says it was (`making`). Absent, its making stays.
   */
  private stamp(id: string, touch: Touch, making: Touched | null | undefined): void {
    const node = this.nodes.get(id);
    if (!node) return;
    // Who, as an op's author is kept: the seat itself, said as the person it is bound to on the way out (`touchesRebound`).
    const by = touch.by;
    const made: Touched = making === null ? { [CREATED_AT]: touch.at, ...(by !== undefined ? { [CREATED_BY]: by } : {}) } : (making ?? madeOf(node));
    this.stampAs(id, { ...made, [UPDATED_AT]: touch.at, ...(by !== undefined ? { [UPDATED_BY]: by } : {}) });
  }

  /** One record's four, exactly these: the record itself where it already says them. */
  private stampAs(id: string, said: Touched): void {
    const node = this.nodes.get(id);
    if (!node) return;
    const record = node as Record<string, unknown>;
    if (TOUCHED_FIELDS.every((key) => record[key] === (said as Record<string, unknown>)[key])) return;
    this.written++;
    this.wrote(id, node.kind);
    // A run of writes open takes a stamp back with the rest (`begin`).
    for (const run of this.trials) if (!run.nodes.has(id)) run.nodes.set(id, node);
    const stamped = withTouches(node, said) as NodeOfSchema<S>;
    this.hold(node, stamped);
    this.nodes.set(id, stamped);
  }

  /** Whether a record holds when it was last touched (`touched.ts`): one from before they were kept may not. */
  hasTouched(id: string): boolean {
    return touchedOf(this.nodes.get(id)).updatedAt !== undefined;
  }

  /**
   * HOW MANY TIMES THIS GRAPH HAS BEEN WRITTEN: primitives applied
   * (records and links added, patched or taken out), a load, a record
   * stamped, the order settled, the whole put back. The
   * same number, the same graph as far as anything reading it can tell,
   * whether or not a listener heard it (a rollback and a stamp are silent).
   * What keeps an answer worked out from the whole graph keys it on this
   * (`Store.violations`).
   */
  get revision(): number {
    // The host's records moving is this graph read anew: counted once for each move it is asked about, so the number only grows.
    if (this.hosted && this.hosted.revision !== this.hostedAt) {
      this.hostedAt = this.hosted.revision;
      this.written += 1;
    }
    return this.written;
  }

  subscribe(listener: GraphListener<S>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // ------------------------------------------------------------ internals

  /** Puts the graph back to a snapshot it held, as stored and silently: nothing a listener saw ever changed. */
  private restore(snapshot: GraphSnapshot<NodeOfSchema<S>>): void {
    this.written++;
    this.orderMoved++;
    this.wroteWhole();
    const stood = new Map([...this.lapsed, ...this.ranks]);
    for (const held of [this.nodes, this.edges, this.linkIds, this.outIndex, this.inIndex, this.ranks, this.lapsed, this.counts, this.archived, this.seats, this.holding]) held.clear();
    this.reordered = false;
    for (const node of snapshot.nodes) this.insertNode(node, true);
    for (const edge of snapshot.edges) this.insertEdge(edge, true);
    /*
     * A GRAPH PUT BACK KEEPS WHERE THINGS STOOD. A store puts its graph back
     * to a snapshot it held whenever a call is refused, and this used to rank
     * everything afresh and forget what had been taken out — so a pending
     * removal rolled back after a refused call put its record back at the
     * END, and a client listed the same records in another order than the
     * server's (the live wire's convergence test, about three runs in five).
     * When every node and every link restored had a rank, in the order it
     * stands (nodes first, then links), this is a graph this one held: each
     * keeps its rank, and what is not in it keeps its own for a rollback. A
     * graph from elsewhere is ranked afresh, as it always was.
     */
    const keys = [...this.ranks.keys()];
    if (keys.every((key, at) => stood.get(key)! > (key[0] === keys[at - 1]?.[0] ? stood.get(keys[at - 1]!)! : 0))) {
      for (const [key, rank] of stood) (this.ranks.has(key) ? this.ranks : this.lapsed).set(key, rank);
      while (this.lapsed.size > 4096) this.lapsed.delete(this.lapsed.keys().next().value!);
    }
  }

  /** One more, or one fewer, record of `kind`. */
  private tally(kind: string, by: number): void {
    this.keep(this.journal?.counts, this.counts, kind);
    this.counts.set(kind, (this.counts.get(kind) ?? 0) + by);
  }

  /** A rank for what just went in: the one it had, when it is being put back in place; the next one otherwise. */
  private place(key: string, inPlace: boolean): boolean {
    const was = inPlace ? this.lapsed.get(key) : undefined;
    this.keep(this.journal?.ranks, this.ranks, key);
    if (was === undefined) {
      this.ranks.set(key, ++this.rank);
      return false;
    }
    this.ranks.set(key, was);
    this.keep(this.journal?.lapsed, this.lapsed, key);
    this.lapsed.delete(key);
    this.reordered = true;
    return true;
  }

  /** What was taken out keeps its rank, for a while: a rollback only ever reaches the recent past. */
  private lapse(key: string): void {
    const rank = this.ranks.get(key);
    if (rank === undefined) return;
    this.keep(this.journal?.ranks, this.ranks, key);
    this.ranks.delete(key);
    this.keep(this.journal?.lapsed, this.lapsed, key);
    this.lapsed.set(key, rank);
    while (this.lapsed.size > 4096) {
      const oldest = this.lapsed.keys().next().value!;
      this.keep(this.journal?.lapsed, this.lapsed, oldest);
      this.lapsed.delete(oldest);
    }
  }

  /**
   * After an in-place put-back, the maps in rank order again — and the
   * links in and out of each record the put-back reached, so a link put
   * back is listed at its record where it stood too, as it is in the graph.
   */
  private settleOrder(): void {
    if (!this.reordered) return;
    this.reordered = false;
    this.written++;
    this.orderMoved++;
    this.inRankOrder();
    for (const { map, key } of this.unsettled.splice(0)) {
      const into = map.get(key);
      if (!into) continue;
      const links = [...into].sort((a, b) => this.ranks.get(EDGE + a)! - this.ranks.get(EDGE + b)!);
      into.clear();
      for (const link of links) into.add(link);
    }
  }

  /** The records and links in the order of their ranks. */
  private inRankOrder(): void {
    const byRank = (prefix: string) => (a: [string, unknown], b: [string, unknown]) => this.ranks.get(prefix + a[0])! - this.ranks.get(prefix + b[0])!;
    const nodes = [...this.nodes.entries()].sort(byRank(NODE));
    this.nodes.clear();
    for (const [id, node] of nodes) this.nodes.set(id, node);
    const edges = [...this.edges.entries()].sort(byRank(EDGE));
    this.edges.clear();
    for (const [id, edge] of edges) this.edges.set(id, edge);
  }

  private emit(diff: GraphDiff<NodeOfSchema<S>>): void {
    if (
      diff.addedNodes.length === 0 &&
      diff.removedNodes.length === 0 &&
      diff.changedNodes.length === 0 &&
      diff.addedEdges.length === 0 &&
      diff.removedEdges.length === 0
    ) {
      return;
    }
    for (const listener of this.listeners) listener(diff);
  }

  private applyOne(primitive: Primitive, restoring: boolean, inPlace: boolean): void {
    this.write(this.judged(primitive, this.reading, restoring), inPlace);
  }

  /** The graph as `judged` reads it: its own records, links and seats. */
  readonly reading: GraphReading<S> = {
    node: (id) => this.nodes.get(id),
    edge: (key) => this.edges.get(key),
    edgesAt: (id) => [...this.outEdges(id), ...this.inEdges(id)],
    linkKey: (id) => this.linkIds.get(id),
    seated: (seat) => [...(this.seats.get(seat) ?? [])],
  };

  /**
   * WHAT ONE PRIMITIVE WRITES, JUDGED: every check applying it makes — the
   * record or link there, an id free, a record or a patch that fits its
   * kind, a link the schema declares — against `at`, the graph as it stands
   * or as earlier primitives of a list would leave it (`wouldRefuse`,
   * `@graview/core/seat`). Throws what applying throws; writes nothing.
   * `restoring`: put back as stored, not judged as a write.
   */
  judged(primitive: Primitive, at: GraphReading<S>, restoring = false): GraphWrite<S> {
    switch (primitive.op) {
      case "add-node":
        assertKnownValues(primitive.node);
        return { op: "add-node", node: this.judgedNode(this.oneSeat(primitive.node as NodeOfSchema<S>, at), at, restoring) };
      case "remove-node": {
        const node = at.node(primitive.node.id);
        if (!node) throw new MissingRecordError(primitive.node.id, NO_SUCH_RECORD.remove);
        return { op: "remove-node", node };
      }
      case "patch-node": {
        const current = at.node(primitive.id);
        if (!current) {
          throw new MissingRecordError(primitive.id, NO_SUCH_RECORD.change);
        }
        assertKnownValues(primitive.after);
        const next = { ...current } as Record<string, unknown>;
        // When it was made and last touched is the fold's to write (`touched.ts`), never a patch's — but for clearing a value a kind once kept under one of the names, which is no stamp.
        const keys = Object.keys(primitive.after).filter((key) => !isTouchedField(key) || (isUnset(primitive.after[key]) && Object.hasOwn(current, key) && (touchedOf(current) as Record<string, unknown>)[key] === undefined));
        for (const key of keys) {
          const value = primitive.after[key];
          // `undefined` in memory, `UNSET` once written down: both mean the
          // key goes away. See `normalize` in primitives.ts.
          if (isUnset(value)) delete next[key];
          else next[key] = value;
        }
        const written = (restoring ? next : this.checkPatch(current, next, keys)) as NodeOfSchema<S>;
        // Only a patch that says whose record this is may change it: an edit of a record two share leaves it as it was.
        return { op: "patch-node", current, next: Object.hasOwn(primitive.after, PERSON_SEAT) ? this.oneSeat(written, at) : written };
      }
      case "splice-text": {
        const current = at.node(primitive.id);
        if (!current) {
          throw new MissingRecordError(primitive.id, NO_SUCH_RECORD.change);
        }
        // Text whose whole has not arrived here: the splice is the whole text's, and the fetch read after it brings it (`Store.fill`).
        if (at === this.reading && this.heldBack?.holds(primitive.id, primitive.field)) {
          this.heldBack.spliced(primitive.id, primitive.field);
          return { op: "keep-edge" };
        }
        const text = (current as Record<string, unknown>)[primitive.field];
        let spliced: string | undefined;
        try {
          if (typeof text === "string" && primitive.field !== "id" && primitive.field !== "kind" && !isTouchedField(primitive.field)) spliced = applySplice(text, primitive);
        } catch {
          // Said below: a splice whose text is not there.
        }
        if (spliced === undefined) {
          throw new GraphError(`Cannot splice ${primitive.id}.${primitive.field}: it does not hold ${JSON.stringify(primitive.removed)} at ${primitive.at}`, "A corrupt op: the text it was made against is not the text the log folds to.");
        }
        const next = { ...current, [primitive.field]: spliced } as Record<string, unknown>;
        return { op: "patch-node", current, next: (restoring ? next : this.checkPatch(current, next, [primitive.field])) as NodeOfSchema<S>, text: true };
      }
      case "add-edge":
        return this.judgedEdge(primitive.edge, at, restoring);
      case "remove-edge": {
        // Named by its own id when it carries one (reserved, `EDGE_FIELDS`), else by where it stands.
        const key = primitive.edge.id === undefined ? edgeId(primitive.edge) : at.linkKey(primitive.edge.id);
        const named = key === undefined ? undefined : at.edge(key);
        if (!named) {
          throw new MissingRecordError(primitive.edge.id ?? edgeId(primitive.edge), NO_SUCH_LINK);
        }
        return { op: "remove-edge", edge: named };
      }
      default:
        // A primitive a newer build wrote: refused, never skipped, so this graph cannot quietly diverge from the log.
        return unknownPrimitive(primitive);
    }
  }

  /** A judged write, made. */
  private write(w: GraphWrite<S>, inPlace: boolean): void {
    switch (w.op) {
      case "add-node":
        this.writeNode(w.node, inPlace);
        return;
      case "add-edge":
        this.writeEdge(w.edge, inPlace);
        return;
      case "keep-edge":
        return;
      case "remove-edge":
        this.deleteEdge(w.edge);
        return;
      case "patch-node": {
        const { current, next: patched } = w;
        this.wrote(current.id, current.kind);
        if (patched.kind !== current.kind) this.wrote(current.id, patched.kind);
        this.keep(this.journal?.nodes, this.nodes, current.id);
        this.hold(current, patched);
        this.nodes.set(current.id, patched);
        if (w.text) return;
        this.mark(current.id, isArchived(patched));
        this.seat(current, patched);
        // A patch that names the kind moves the record between counts.
        if (patched.kind !== current.kind) this.tally(current.kind, -1), this.tally(patched.kind, 1);
        return;
      }
      case "remove-node": {
        const node = w.node;
        const id = node.id;
        this.wrote(id, node.kind);
        for (const edge of [...this.outEdges(id), ...this.inEdges(id)]) {
          this.deleteEdge(edge);
        }
        this.tally(node.kind, -1);
        this.mark(id, false);
        this.seat(node, undefined);
        this.keep(this.journal?.nodes, this.nodes, id);
        if (this.journal?.nodes.get(id) !== undefined) this.journal!.moved = true;
        this.hold(node, undefined);
        this.nodes.delete(id);
        this.lapse(NODE + id);
        this.unindex(this.outIndex, id);
        this.unindex(this.inIndex, id);
        return;
      }
    }
  }

  private check(node: unknown): NodeOfSchema<S> {
    if (!this.validate) return node as NodeOfSchema<S>;
    try {
      return this.schema.parseNode(node) as NodeOfSchema<S>;
    } catch (error) {
      if (this.lacksOnlyWhatItMay(node, error)) return node as NodeOfSchema<S>;
      throw this.refusal(node, error);
    }
  }

  /**
   * A PATCH IS JUDGED ON WHAT IT WRITES (FR-28). The fields it writes must
   * fit, and are taken as the declaration reads them (a cleared field with
   * a default takes it). The record as a whole may not come out fitting
   * less than it went in — but a misfit it already held, in a field the
   * patch does not touch, stays as stored: renaming a person is not refused
   * because of an address an older declaration accepted, and nothing the
   * patch did not write is parsed into something else.
   */
  private checkPatch(current: NodeOfSchema<S>, next: Record<string, unknown>, asWritten: readonly string[]): NodeOfSchema<S> {
    if (!this.validate) return next as NodeOfSchema<S>;
    const shape = (this.schema.tryDefinition(String(next["kind"]))?.fields as { shape?: Record<string, { safeParse(value: unknown): { success: boolean; data?: unknown } }> } | undefined)?.shape;
    if (!shape) return this.check(next);
    // A date and time an earlier version took, written again as it is held (a whole record saved), is not set by the patch (`moment-from-before.ts`).
    const written = asWritten.filter((field) => !(Object.hasOwn(current, field) && current[field as never] === next[field] && momentFromBefore(next[field]) && checksMoment(shape[field])));
    for (const field of written) {
      // The framework's marks — archived (FR-173), left alone — are not fields: written as they are.
      if (field === "id" || field === "kind" || MARKS.has(field)) continue;
      const declared = Object.hasOwn(shape, field) ? shape[field] : undefined;
      // A field the kind does not declare is not written, as a parse would strip it.
      if (!declared) {
        delete next[field];
        continue;
      }
      const read = declared.safeParse(next[field]);
      if (!read.success) continue; // judged with the whole record below, and refused there
      if (read.data === undefined) delete next[field];
      else next[field] = read.data;
    }
    const failing = misfit(this.schema, next);
    if (failing === undefined) return next as NodeOfSchema<S>;
    const before = misfit(this.schema, current)?.fields ?? new Set<string>();
    if ([...failing.fields].some((field) => written.includes(field) || !before.has(field))) {
      throw this.refusal(next, failing.error);
    }
    return next as NodeOfSchema<S>;
  }


  /** Why a node was refused, in the app's own words. */
  private refusal(node: unknown, error: unknown): Error {
    if (error instanceof SchemaError) return error;
    {
      const id = (node as { id?: string })?.id ?? "?";
      const kind = (node as { kind?: string })?.kind ?? "?";
      /*
       * A PERSON READS THIS. It is not only a developer's console message:
       * a refused undo shows its reason in the activity rail, so the raw
       * validator dump — `[ { "code": "invalid_value", "values": [ … ],
       * "path": [ "urgency" ] … } ]` — went straight into the interface,
       * beside a sentence about a thing called "Pay the deposit". The field
       * is named in the app's own words and the node by its label.
       */
      const definition = this.schema.tryDefinition(kind);
      const named =
        definition && node && typeof node === "object"
          ? labelOf(definition, node as never)
          : id;
      return new GraphError(
        `${named} does not match what ${kind} declares`,
        readably(error),
      );
    }
  }

  /** Whether a record fails its kind only by fields it does not hold, each one its host may have kept (`mayLack`). */
  private lacksOnlyWhatItMay(node: unknown, error: unknown): boolean {
    const lacking = this.lacking;
    if (!lacking || node === null || typeof node !== "object") return false;
    const kind = String((node as { kind?: unknown }).kind);
    const issues = (error as { issues?: readonly { path?: readonly PropertyKey[]; code?: string }[] }).issues ?? [];
    return issues.length > 0 && issues.every((issue) => {
      const field = issue.path?.length === 1 ? issue.path[0] : undefined;
      return typeof field === "string" && issue.code !== "unrecognized_keys" && !Object.hasOwn(node, field) && lacking(kind, field);
    });
  }

  /** `held`: put in as it is (a load, a restore), not judged as a write. */
  private insertNode(node: NodeOfSchema<S>, held: boolean, inPlace = false): void {
    this.writeNode(this.judgedNode(node, this.reading, held), inPlace);
  }

  /** A record to add, judged: its id free in `at`, and — not held — its fields fitting its kind. */
  private judgedNode(node: NodeOfSchema<S>, at: GraphReading<S>, held: boolean): NodeOfSchema<S> {
    if (at.node(node.id)) {
      throw new GraphError(`Duplicate node id "${node.id}"`);
    }
    return held ? node : this.check(node);
  }

  private writeNode(node: NodeOfSchema<S>, inPlace: boolean): void {
    this.wrote(node.id, node.kind);
    this.keep(this.journal?.nodes, this.nodes, node.id);
    this.hold(undefined, node);
    this.nodes.set(node.id, node);
    if (isArchived(node)) this.mark(node.id, true);
    this.seat(undefined, node);
    this.tally(node.kind, 1);
    this.place(NODE + node.id, inPlace);
  }

  private insertEdge(edge: GraphEdge, held: boolean, inPlace = false): void {
    const judged = this.judgedEdge(edge, this.reading, held);
    if (judged.op === "add-edge") this.writeEdge(judged.edge, inPlace);
  }

  /** A link to add, judged in `at`: both its records there, the schema declaring it (not held), its own id and data; the same link again is nothing new. */
  private judgedEdge(edge: GraphEdge, at: GraphReading<S>, held: boolean): GraphWrite<S> {
    const from = at.node(edge.from);
    const to = at.node(edge.to);
    if (!from || !to) {
      const missing = from ? edge.to : edge.from;
      throw new MissingRecordError(missing, NO_SUCH_RECORD.link);
    }
    if (this.validate && !held && !this.schema.edgeAllowed(edge.kind, from.kind, to.kind)) {
      const declared = this.schema.edge(edge.kind);
      // Each declaring kind's own targets, this one's first: the union of them all allows pairs no one kind does, and said so of the pair it refused.
      const kinds = declared ? [from.kind, ...declared.from].filter((kind, at, all) => declared.from.includes(kind) && all.indexOf(kind) === at) : [];
      throw new GraphError(
        `Edge "${edge.kind}" is not declared from ${from.kind} to ${to.kind}`,
        declared ? `Declared: ${kinds.map((kind) => `${kind} -> ${[(this.schema.tryDefinition(kind)!.edges as Record<string, { to: unknown }>)[edge.kind]!.to].flat().join("|")}`).join("; ")}` : `No edge kind "${edge.kind}" is declared in this schema`,
      );
    }
    const id = edgeId(edge);
    /*
     * A LINK'S OWN ID AND DATA (reserved, EDGE_FIELDS), judged on a write.
     * One link of a kind per pair, still: the same link again is nothing
     * new, as it always was; one that says it is another — an id of its
     * own — is refused, and so is an id another link already holds.
     */
    if (!held && (edge.id !== undefined || edge.data !== undefined)) {
      const there = at.edge(id);
      const problem = edgeFieldsProblem(edge) ?? (there && edge.id !== undefined && there.id !== edge.id ? `A second "${edge.kind}" link between two records is not allowed yet` : (at.linkKey(edge.id!) ?? id) !== id ? `Link id "${edge.id}" is already taken` : undefined);
      if (problem) throw new GraphError(problem);
    }
    return at.edge(id) ? { op: "keep-edge" } : { op: "add-edge", edge };
  }

  private writeEdge(edge: GraphEdge, inPlace: boolean): void {
    const id = edgeId(edge);
    this.wrote(edge.from, this.nodes.get(edge.from)?.kind);
    this.wrote(edge.to, this.nodes.get(edge.to)?.kind);
    this.keep(this.journal?.edges, this.edges, id);
    this.edges.set(id, edge);
    if (edge.id !== undefined) {
      this.keep(this.journal?.linkIds, this.linkIds, edge.id);
      this.linkIds.set(edge.id, id);
    }
    const back = this.place(EDGE + id, inPlace);
    this.index(this.outIndex, edge.from, id);
    this.index(this.inIndex, edge.to, id);
    // Put back where it stood: listed at each of its records where it stood too, once the list is applied (`settleOrder`).
    if (back) this.unsettled.push({ map: this.outIndex, key: edge.from }, { map: this.inIndex, key: edge.to });
  }

  private deleteEdge(edge: GraphEdge): void {
    const id = edgeId(edge);
    this.wrote(edge.from, this.nodes.get(edge.from)?.kind);
    this.wrote(edge.to, this.nodes.get(edge.to)?.kind);
    const held = this.edges.get(id)?.id;
    if (held !== undefined) {
      this.keep(this.journal?.linkIds, this.linkIds, held);
      this.linkIds.delete(held);
    }
    this.keep(this.journal?.edges, this.edges, id);
    if (this.journal?.edges.get(id) !== undefined) this.journal!.moved = true;
    this.edges.delete(id);
    this.lapse(EDGE + id);
    this.unlink(this.outIndex, edge.from, id);
    this.unlink(this.inIndex, edge.to, id);
  }

  private index(map: Map<string, Set<string>>, key: string, id: string): void {
    let links = map.get(key);
    if (!links) {
      map.set(key, (links = new Set()));
      this.journal?.indexed.push({ map, key, set: null });
    }
    if (links.has(id)) return;
    links.add(id);
    this.journal?.indexed.push({ map, key, link: id, added: true });
  }

  /** A link out of the links in or out of a record (`index`). */
  private unlink(map: Map<string, Set<string>>, key: string, id: string): void {
    if (map.get(key)?.delete(id)) this.journal?.indexed.push({ map, key, link: id, added: false });
  }

  /** A record's links in or out, all of them taken out with it. */
  private unindex(map: Map<string, Set<string>>, key: string): void {
    const links = map.get(key);
    if (!links) return;
    map.delete(key);
    this.journal?.indexed.push({ map, key, set: links });
  }

  /** Before the list being applied first writes `key` of `held`, what it held there (`Journal`). */
  private keep<K, V>(kept: Map<K, V | undefined> | undefined, held: Map<K, V>, key: K): void {
    if (kept !== undefined && !kept.has(key)) kept.set(key, held.get(key));
  }

  /** A record marked archived, or not (FR-173). */
  private mark(id: string, archived: boolean): void {
    if (this.archived.has(id) === archived) return;
    const journal = this.journal;
    if (journal && !journal.archived.has(id)) journal.archived.set(id, !archived);
    this.archived[archived ? "add" : "delete"](id);
  }

  private edgesFrom(ids: Set<string> | undefined, kind?: string): GraphEdge[] {
    if (!ids) return [];
    const result: GraphEdge[] = [];
    for (const id of ids) {
      const edge = this.edges.get(id);
      if (edge && (kind === undefined || edge.kind === kind)) result.push(edge);
    }
    return result;
  }

  private resolve(
    ids: Set<string> | undefined,
    kind: string | undefined,
    end: "from" | "to",
  ): NodeOfSchema<S>[] {
    const result: NodeOfSchema<S>[] = [];
    for (const edge of this.edgesFrom(ids, kind)) {
      const node = this.nodes.get(edge[end]);
      if (node) result.push(node);
    }
    return result;
  }

  /** Keeps `holding` as a record goes from `before` to `after`: either absent, either archived, of one kind or another. */
  private hold(before: NodeOfSchema<S> | undefined, after: NodeOfSchema<S> | undefined): void {
    if (this.holding.size === 0) return;
    if (before) for (const held of this.holding.get(before.kind) ?? []) this.holdOne(held, before, false);
    if (after) for (const held of this.holding.get(after.kind) ?? []) this.holdOne(held, after, true);
  }

  /** One live record put under, or taken from, the key its field compares as. */
  private holdOne(held: { readonly field: string; readonly asWritten: boolean; readonly holders: Map<string, Set<string>> }, node: NodeOfSchema<S>, holds: boolean): void {
    if (isArchived(node)) return;
    const key = uniqueKeyOf((node as Record<string, unknown>)[held.field], held.asWritten);
    if (key === undefined) return;
    let ids = held.holders.get(key);
    if (holds) {
      if (!ids) held.holders.set(key, (ids = new Set()));
      ids.add(node.id);
    } else if (ids) {
      ids.delete(node.id);
      if (ids.size === 0) held.holders.delete(key);
    }
  }

  /** Keeps `seats` as a record of the people kind is bound, unbound, made or taken out. */
  private seat(before: { readonly id: string; readonly kind: string } | undefined, after: { readonly id: string; readonly kind: string } | undefined): void {
    const of = (node: { readonly kind: string } | undefined) => (node && (this.schema.tryDefinition(node.kind) as { readonly people?: boolean } | undefined)?.people ? personSeatOf(node) : undefined);
    const was = of(before);
    const now = of(after);
    if (was === now) return;
    for (const seat of [was, now]) {
      if (seat !== undefined && this.journal && !this.journal.seats.has(seat)) {
        const ids = this.seats.get(seat);
        this.journal.seats.set(seat, ids && [...ids]);
      }
    }
    if (was !== undefined) {
      const ids = this.seats.get(was);
      ids?.delete(before!.id);
      if (ids?.size === 0) this.seats.delete(was);
    }
    if (now !== undefined) {
      let ids = this.seats.get(now);
      if (!ids) this.seats.set(now, (ids = new Set()));
      ids.add(after!.id);
    }
  }

  /** Whether a record is one of the archived. */
  private readonly held = (node: { readonly id: string }): boolean => this.archived.has(node.id);

  /**
   * What a read reaches of `all` (FR-173): every one when it asks for
   * `"all"`, or for the live while none is archived; else those whose
   * `archived` is what it asks. A link is archived when either end is.
   */
  private reach<T>(all: T[], options: ArchivedOption | undefined, archived: (one: T) => boolean): T[] {
    const asked = options?.archived ?? false;
    return asked === "all" || (!asked && !this.archived.size) ? all : all.filter((one) => archived(one) === asked);
  }
}

// Known by what it is from whichever copy of core made it (`across-copies.ts`).
knownAcrossCopies(GraphError, "GraphError");
knownAcrossCopies(MissingRecordError, "MissingRecordError");
