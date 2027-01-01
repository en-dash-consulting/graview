/**
 * `@graview/core/publishing` — HOW AN APP THAT PUBLISHES IS SERVED
 * (Roadmap f-publishing-lifecycle).
 *
 * An app declared `publishing: { mode: "on-publish" }` serves the head to
 * its `working` roles and, to every other seat, the app as it stood at the
 * last publish. A live app needs none of that, so it lives here, apart
 * from `@graview/core`: loaded, it teaches the store the `publish` act and
 * its published seq, and `seenBy` how to serve a reader (`PUBLISHING`).
 * Until it is, a store of such an app offers no `publish`, says no
 * published seq (a checkpoint then holds the whole log), and refuses to
 * serve a reader — it fails closed, never handing a reader the head.
 *
 * A host that serves seats loads it — `@graview/ship`'s server entry and
 * live protocol, `@graview/pages/static`, `@graview/core/linked`, the
 * command line and the agent tools import it. A page fetches it with
 * `@graview/core/past`, which imports it, since a reader's view folds the
 * past: `GraviewProvider` fetches that before it draws an app that
 * publishes, and a live app's page carries none of it.
 */
import type { GraphDiff } from "./graph/diff.js";
import type { Primitive } from "./graph/primitives.js";
import { ActRefusal } from "./refused.js";
import { ownPersonOf } from "./own-person.js";
import type { AnyMutationDefinition } from "./mutations/types.js";
import type { Epoch, OperationLog } from "./ops/log.js";
import type { Operation } from "./ops/types.js";
import { pastOf } from "./past.js";
import { markSeat } from "./seat-of.js";
import { FIELD_SIGHT } from "./permissions/sight.js";
import type { Principal, Refusal } from "./permissions/types.js";
import type { Publishing, PublishingServed } from "./publish.js";
import type { AnySchema } from "./schema/schema.js";
import type { SeenOptions, Viewed } from "./seen.js";

/** The store's and the seat view's own (`publish.ts`), found by its key: nothing of a page's first chunk is imported here. */
const PUBLISHING: PublishingServed = ((globalThis as Record<symbol, PublishingServed | undefined>)[Symbol.for("@graview/core:publishing")] ??= {});
/** What the seat view lends, once its module has run — which it has wherever a store is served. */
const kit = () => PUBLISHING.kit!;

/*
 * Written out here rather than imported where they are kept (`PUBLISH`,
 * `onPublish` and `bound`), so a page that fetches
 * this asks its first chunk for as few names as it can.
 */
const NAME = "publish";
const publishes = (publishing: Publishing | undefined): publishing is Publishing => publishing?.mode === "on-publish";
const bound = (target: object, prop: PropertyKey): unknown => {
  const value = Reflect.get(target, prop, target);
  return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
};

/**
 * "PUBLISH": no record is its subject and it makes none. Its one argument,
 * `through`, publishes through an earlier seq; absent, everything to the
 * head. The store writes its op itself (`publishedThrough`), so its body
 * is never run; offered, as the store offers it, to `publishers`.
 */
let made: object | undefined;
const act = (): object => (made ??= Object.freeze({ name: NAME, title: "Publish", description: "Publish what collaborators have changed, so readers see it.", input: PUBLISHING.input!(), apply() {} }));
export const publishMutation = <S extends AnySchema>(): AnyMutationDefinition<S> => act() as unknown as AnyMutationDefinition<S>;

/** What of a store publishing reads and writes: its declaration, its log, and whether it is a past. */
type Held = { readonly publishing: Publishing | undefined; readonly past?: unknown; readonly log: OperationLog };

/** What of a log publishing reads: its ops, what was undone, and the checkpoint it begins at. */
type Published = Pick<OperationLog, "all" | "undoneIds" | "epochs">;

/**
 * The `publishedThrough` of the standing publish ops before `before`,
 * newest first, as many as `count` — and, when the tail holds fewer, the
 * one its checkpoint kept (FR-23), since what stood published behind the
 * horizon was archived with the ops that said it.
 */
function standingPublishes(log: Published, before: number, count: number): number[] {
  const ops = log.all();
  const found: number[] = [];
  let undone: Set<string> | undefined;
  for (let at = ops.length - 1; at >= 0 && found.length < count; at--) {
    const op = ops[at]!;
    if (op.seq >= before || op.publishedThrough === undefined || (undone ??= log.undoneIds()).has(op.id)) continue;
    found.push(op.publishedThrough);
  }
  if (found.length < count) {
    const kept = [...log.epochs()].reverse().find((epoch) => epoch.horizon)?.publishedThrough;
    if (kept !== undefined) found.push(kept);
  }
  return found;
}

/**
 * HOW FAR READERS ARE SERVED: the `publishedThrough` of the last publish
 * op that stands (an undone one does not — undoing a publish takes readers
 * back to the one before), else the one the checkpoint the log begins at
 * kept, or `undefined` when nothing was ever published. Kept per log while
 * its length and last op are the ones it was read at.
 */
const READ = new WeakMap<object, { readonly length: number; readonly last: string | undefined; readonly from: readonly Epoch[]; readonly seq: number | undefined }>();
export function publishedSeqOf(log: Published): number | undefined {
  const ops = log.all();
  const last = ops.at(-1)?.id;
  const from = log.epochs();
  const held = READ.get(log);
  if (held && held.length === ops.length && held.last === last && held.from === from) return held.seq;
  const seq = standingPublishes(log, Number.POSITIVE_INFINITY, 1)[0];
  READ.set(log, { length: ops.length, last, from, seq });
  return seq;
}

/** What a publish through `through` would publish: how many changes (batches that stand), and the first and last seq among them. */
export interface Drafts {
  readonly changes: number;
  readonly first?: number;
  readonly last?: number;
}

/**
 * THE DRAFTS A PUBLISH THROUGH `through` WOULD PUBLISH: every change that
 * stands — a batch not undone — with an op that changed the app from what
 * stands published (or the horizon) up to `through`. What a publish says
 * ("Publish 3 changes") and what a workflow's publish step says it
 * published (Roadmap f-workflow-step-publishes).
 */
export function draftsOf(log: Pick<OperationLog, "all" | "undoneIds" | "epochs" | "batches" | "horizon">, through: number): Drafts {
  const was = publishedSeqOf(log) ?? log.horizon;
  let changes = 0;
  let first: number | undefined;
  let last: number | undefined;
  for (const one of log.batches()) {
    if (one.undone) continue;
    // What changed the app: a suggestion, a vote or a publish waiting beside the drafts changes no record.
    const drafts = one.ops.filter((op) => op.seq >= was && op.seq < through && op.publishedThrough === undefined && op.primitives.length > 0);
    if (drafts.length === 0) continue;
    changes++;
    for (const op of drafts) {
      first = first === undefined ? op.seq : Math.min(first, op.seq);
      last = last === undefined ? op.seq : Math.max(last, op.seq);
    }
  }
  return { changes, ...(first !== undefined ? { first } : {}), ...(last !== undefined ? { last } : {}) };
}

/** Who may publish: a refusal in a sentence when this principal may not — whoever holds none of `publishers` (else `working`), the system aside. */
export function publishRefusal(publishing: Publishing | undefined, principal: Principal): Refusal | undefined {
  if (!publishes(publishing)) return { mutation: NAME, message: "this app is live: every edit reaches its readers as it is made, so there is nothing to publish.", wouldNeed: [] };
  const roles = publishing.publishers ?? publishing.working;
  if (!kit().reads({ mode: "on-publish", working: roles }, principal)) return undefined;
  return { mutation: NAME, message: `only ${roles.join(", ") || "nobody"} may publish.`, wouldNeed: [...roles] };
}

/**
 * THE MARKER A PUBLISH IS: one op that touches no record and says how far
 * readers are served — through itself, or through `through` when the call
 * names an earlier seq the store holds — appended to the store's log.
 */
const publishOp: NonNullable<typeof PUBLISHING.op> = (held, made, call, batch, author, options) => {
  const { log } = held as Held;
  const seq = log.length;
  const asked = call.args["through"];
  if (asked !== undefined && (!Number.isInteger(asked) || (asked as number) < log.horizon || (asked as number) > seq)) {
    throw new RangeError(`Cannot publish through seq ${String(asked)}: this store holds seqs ${log.horizon} to ${seq}.`);
  }
  const through = (asked as number | undefined) ?? seq + 1;
  const was = publishedSeqOf(log) ?? log.horizon;
  const changes = draftsOf(log, through).changes;
  const op = {
    id: made.id,
    seq,
    batch,
    author,
    intent: through < was ? "Take back what was published" : `Publish ${changes === 1 ? "1 change" : `${changes} changes`}`,
    ...(options.intent !== undefined ? { batchIntent: options.intent } : {}),
    mutation: call,
    primitives: [],
    reads: [],
    writes: [],
    at: made.at,
    ...(options.via !== undefined ? { via: options.via as never } : {}),
    // Why, where a caller said: a workflow's run names itself on what it publishes, as on every op it makes.
    ...(options.lineage !== undefined ? { lineage: options.lineage as never } : {}),
    publishedThrough: through,
  } as Operation;
  log.append(op);
  return op;
};

/** The reads a reader's view answers from what was published, a name read as it was published with them; every other read answers over what was published too (`acting`), and every act goes to the head. */
const PUBLISHED_READS = new Set<PropertyKey>(["graph", "log", "snapshot", "batches", "violations", "findings", "canUndo", "servedSeq", "checkpoint", "resolveRef"]);

/** What a reader asks of an act, and does, judged over what was published (`judging`): the head's acts and policy, never its records. */
const JUDGED = new Set<PropertyKey>(["apply", "applyAll", "previewAll", "preview", "undo", "redo", "wouldChange", "wouldDo", "wouldApply", "missingFor", "permits", "mayPropose", "mayUndo", "personOf", "judgedAs", "permittedMutations", "kindsKeptFrom", "mayAdminister"]);

/** Each reader's view, and a rehearsal of what it judges a call on (`PUBLISHING.rehearsalOf`). */
const REHEARSED = new WeakMap<object, () => object | undefined>();

/** A change's answer: its ops, its batch and what it minted. */
type Done = { readonly ops: readonly Operation[]; readonly batch: string; readonly minted?: readonly unknown[] } & Record<string, unknown>;
/** A store as a reader's call is judged and done on it. */
type Judging = Record<"applyAll" | "undo" | "redo", (...args: unknown[]) => Done> & {
  rehearsal(over?: object): Judging;
  mayUndoHere(batchIds: unknown, principal: Principal): { readonly ok: boolean; readonly check?: { readonly ok: boolean; readonly reason?: string } };
  mayUndo(batchIds: unknown, principal?: Principal): unknown;
  readonly version: number;
  readonly mutations: unknown;
  readonly policy: unknown;
  readonly graph: { getNode(id: string): object | undefined; applyPrimitives(primitives: readonly Primitive[]): unknown };
  readonly log: { opsInBatch(batch: string): readonly unknown[] };
  readonly violations?: unknown;
  sightClock(): { readonly epoch: number };
  today(): unknown;
  now: () => string;
};

/** The records a change makes, in order: not the seat's own person, made once at the head. */
const madeIds = (done: { readonly ops: readonly Operation[] }): string[] =>
  done.ops.flatMap((op) => op.primitives.flatMap((one) => (one.op === "add-node" && !Object.hasOwn(one.node, "$seat") ? [one.node.id] : [])));
/**
 * A change's answer with the records it made said by the ids `to` made,
 * one for one: each value, and each key, that is one of them whole — a
 * record's id, a link's end, a field that names one.
 */
const renamed = <T extends { readonly ops: readonly Operation[]; readonly minted?: readonly unknown[] }>(done: T, to: { readonly ops: readonly Operation[] }): T => {
  const from = madeIds(done);
  const into = madeIds(to);
  if (from.length !== into.length || from.every((id, at) => id === into[at])) return done;
  const as = new Map(from.flatMap((id, at) => (id !== into[at] ? [[id, into[at]!] as const] : [])));
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return as.get(value) ?? value;
    if (Array.isArray(value)) return value.map(walk);
    if (value === null || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [as.get(key) ?? key, walk(one)]));
  };
  return walk(done) as T;
};
const tooLate = (): ActRefusal => new ActRefusal("This change can't be made now: what it acts on has changed since you last saw it. Nothing changed.", "invalid");
/** Whether a refusal of a seat's own change, taken back at the head, says nothing of anything else there: that it is not the seat's, or is taken back already. */
const saysOnlyOfItsOwn = (error: unknown): boolean => (error as { readonly name?: unknown } | undefined)?.name === "PermissionDeniedError" || (error as { readonly check?: { readonly reason?: unknown } } | undefined)?.check?.reason === "missing";

/**
 * A CHANGE DONE AT THE HEAD, TOLD AS WHAT WAS PUBLISHED: each record it
 * names as the seat is served it (one only the head holds by its id and
 * kind alone), each field it writes as published, and no problem of the
 * head's — so nothing of what waits to be published is told.
 */
function asPublished(done: Done, served: { getNode(id: string): object | undefined }, problems: unknown, seq: number, nameOf: (id: string) => string | undefined, intent: string): Done {
  const shown = (id: string): boolean => served.getNode(id) !== undefined;
  const record = (node: { readonly id: string; readonly kind: string }): object => served.getNode(node.id) ?? { id: node.id, kind: node.kind };
  const fields = (id: string, names: readonly string[]): Record<string, unknown> => {
    const held = served.getNode(id) as Record<string, unknown> | undefined;
    return held ? Object.fromEntries(names.filter((name) => Object.hasOwn(held, name)).map((name) => [name, held[name]])) : {};
  };
  const edgeShown = (edge: { readonly from: string; readonly to: string }): boolean => shown(edge.from) && shown(edge.to);
  const primitive = (one: Primitive): Primitive | undefined => {
    switch (one.op) {
      case "add-node":
      case "remove-node":
        return { op: one.op, node: record(one.node) } as Primitive;
      case "patch-node":
        return { op: "patch-node", id: one.id, before: fields(one.id, Object.keys(one.before)), after: fields(one.id, Object.keys(one.after)) };
      case "splice-text":
        return { op: "patch-node", id: one.id, before: fields(one.id, [one.field]), after: fields(one.id, [one.field]) };
      case "add-edge":
      case "remove-edge":
        return edgeShown(one.edge) ? one : undefined;
      default:
        return undefined;
    }
  };
  const inverseOf = (one: Primitive): Primitive => {
    if (one.op === "add-node") return { op: "remove-node", node: one.node };
    if (one.op === "remove-node") return { op: "add-node", node: one.node };
    if (one.op === "add-edge") return { op: "remove-edge", edge: one.edge };
    if (one.op === "remove-edge") return { op: "add-edge", edge: one.edge };
    if (one.op === "patch-node") return { op: "patch-node", id: one.id, before: one.after, after: one.before };
    return one;
  };
  const primitivesOf = (list: readonly Primitive[]): Primitive[] => list.map(primitive).filter((one): one is Primitive => one !== undefined);
  const ids = (list: readonly string[]): string[] => list.filter(shown);
  const diff = done["diff"] as GraphDiff<never> | undefined;
  const all = done.ops.flatMap((op) => primitivesOf(op.primitives));
  return {
    batch: done.batch,
    ...(done.minted ? { minted: done.minted } : {}),
    // Each op made anew, named within its batch and placed after what was published, as a judged change's are; what it takes back named as the seat was told it.
    ops: done.ops.map((op, at) => {
      const named = op.undoes === undefined ? undefined : nameOf(op.undoes);
      const primitives = primitivesOf(op.primitives);
      return {
        id: `${done.batch}:${at}`,
        seq: seq + at,
        batch: done.batch,
        author: op.author,
        intent,
        mutation: null,
        primitives,
        inverse: [...primitives].reverse().map(inverseOf),
        reads: ids(op.reads),
        writes: ids(op.writes),
        at: op.at,
        ...(op.via !== undefined ? { via: op.via } : {}),
        ...(named !== undefined ? { undoes: named } : {}),
      } as unknown as Operation;
    }),
    primitives: all,
    reads: ids((done["reads"] as readonly string[] | undefined) ?? []),
    writes: ids((done["writes"] as readonly string[] | undefined) ?? []),
    intent,
    diff: {
      addedNodes: (diff?.addedNodes ?? []).map(record),
      removedNodes: (diff?.removedNodes ?? []).map(record),
      changedNodes: (diff?.changedNodes ?? []).map((change) => ({ fields: [], before: record((change as { before: { id: string; kind: string } }).before), after: record((change as { after: { id: string; kind: string } }).after) })),
      addedEdges: (diff?.addedEdges ?? []).filter(edgeShown),
      removedEdges: (diff?.removedEdges ?? []).filter(edgeShown),
      touched: ids(diff?.touched ?? []),
    },
    introduces: [],
    resolves: [],
    violationsAfter: problems ?? [],
  } as unknown as Done;
}

/**
 * THE APP AS A READER IS SERVED IT, in an app that publishes: its graph,
 * log, problems and history are those of the app as it stood at the last
 * publish (`pastOf`) — before the first, the start of the log (the seed,
 * or the horizon of a log compacted past it) — as the seat may see it;
 * and every act, preview and permission still goes to the store and is
 * judged at the head, where what the reader writes lands — read by readers
 * when it is next published. It follows the published seq as a publish (or
 * the undo of one) moves it, and tells its subscribers only when it does,
 * with the change between the two.
 */
function servedBehind<T extends Viewed>(store: T, principal: Principal): T {
  const { seatView, viewsOf, viewKey, keepSeat, diff: diffSnapshots, acts } = kit();
  const views = viewsOf(store);
  const key = viewKey(principal, "published");
  const held = views.get(key);
  if (held) return held as T;
  const head = seatView(store, principal);
  let kept: { readonly seq: number; readonly id: string | undefined; readonly view: T; readonly of: object } | undefined;
  /** The view served now, and the store it is a view of: the head's, or the app as it stood at the last publish. */
  const served = (): { readonly view: T; readonly of: object } => {
    // Behind the horizon only where the checkpoint kept the app as it stood there (`Epoch.published`); else never past it.
    const wanted = store.publishedSeq ?? store.log.horizon;
    const seq = wanted < store.log.horizon && !store.log.horizonEpoch()?.published?.some((kept) => kept.seq === wanted) ? store.log.horizon : wanted;
    // The seat's view at the head, asked each time: what it is served moves with the log (`seatView` keeps it).
    if (seq >= store.log.length) return { view: seatView(store, principal), of: store };
    const id = store.log.all()[seq - 1 - store.log.horizon]?.id;
    if (kept?.seq !== seq || kept.id !== id) {
      const past = pastOf(store as never, seq) as unknown as T;
      kept = { seq, id, view: seatView(past, principal), of: past };
    }
    return kept;
  };
  const now = (): T => served().view;
  /** The view served now as its seat is served it: what is kept from the seat judged on the app the view is of. */
  const sighted = (): object => {
    const { view, of } = served();
    return FIELD_SIGHT.held?.(of, view, principal) ?? view;
  };
  const seqOf = (served: T): number => (served as unknown as { readonly servedSeq: number }).servedSeq;
  const subscribe = (listener: (diff: GraphDiff<never>, ops: readonly Operation[]) => void) => {
    let from = seqOf(now());
    let shot = now().graph.snapshot();
    return store.subscribe((() => {
      const served = now();
      const to = seqOf(served);
      if (to === from) return;
      const after = served.graph.snapshot();
      const ops = to > from ? served.log.all().filter((op) => op.seq >= from) : [];
      const diff = diffSnapshots(shot as never, after as never) as GraphDiff<never>;
      [from, shot] = [to, after];
      listener(diff, ops);
    }) as never);
  };
  /*
   * WHAT IT DOES AND ASKS AS ITS SEAT, over what was published: a record
   * read, the store a call is judged on, whose person, what is typed
   * together or held back — each of a record the reader is served now,
   * never one only the head holds. Its acts still land at the head.
   */
  const acting = acts(principal, () => view);
  /*
   * WHAT A READER'S CALL IS JUDGED ON: the head's acts, policy and clock
   * over the app as it was published — one copy for each publish, kept
   * while the store's acts, its policy and the seat's own person stand,
   * and the store itself where nothing waits to be published. Every answer
   * about an act (what it would do, whether it changes anything, a
   * preview, a refusal, whose person) is said there. A change judged there
   * is done at the head, as the head does it, and told as judged (`landed`).
   */
  let judging: { readonly at: number; readonly of: object; readonly acts: unknown; readonly policy: unknown; readonly person: object | undefined; readonly epoch: number; readonly day: unknown; readonly twin: Judging; readonly on: object } | undefined;
  const judged = (): object => {
    const { of } = served();
    if (of === store) return store;
    const own = store as unknown as Judging;
    // A new day or a change to who sees what is judged afresh, as the head would judge it.
    const epoch = own.sightClock().epoch;
    const day = own.today();
    if (judging?.at === own.version && judging.of === of && judging.epoch === epoch && judging.day === day) return judging.on;
    // The seat's own person, made at the head by its own first act and not yet published, is there for it too (one the host bound it to is not, until it is published): `$me` is the same record over both readings.
    const person = ownPersonOf(store as never, principal, (of as unknown as { servedSeq: number }).servedSeq);
    if (judging?.of === of && judging.acts === own.mutations && judging.policy === own.policy && judging.person === person && judging.epoch === epoch && judging.day === day) {
      judging = { ...judging, at: own.version };
      return judging.on;
    }
    const twin = own.rehearsal(of);
    if (person && !twin.graph.getNode(person.id)) twin.graph.applyPrimitives([{ op: "add-node", node: person } as Primitive]);
    const on = new Proxy(twin, {
      get: (target, prop) => {
        switch (prop) {
          case "apply":
            return (call: unknown, options?: object) => landed(twin, "applyAll", [[call], options]);
          case "applyAll":
            return (calls: unknown, options?: object) => landed(twin, "applyAll", [calls, options]);
          case "undo":
          case "redo":
            return (batchIds: unknown, options?: object) => takenBack(twin, prop, batchIds, options);
          case "mayUndo":
            return (batchIds: unknown, other?: Principal) => (ownSince(twin, batchIds, other) ? ownMayUndo(batchIds, other ?? principal) : twin.mayUndo(batchIds, other ?? principal));
          default:
            return bound(target, prop);
        }
      },
    });
    judging = { at: own.version, of, acts: own.mutations, policy: own.policy, person, epoch, day, twin, on };
    return on;
  };
  const batchesOf = (batchIds: unknown): readonly string[] => (typeof batchIds === "string" ? [batchIds] : (batchIds as readonly string[]));
  /**
   * Whether the batches named are this seat's own, made since what was
   * published and held only at the head: what it takes back there. Any
   * other is judged over what was published, where one only the head
   * holds is no change at all.
   */
  const ownSince = (twin: Judging, batchIds: unknown, seat: Principal | undefined): boolean => {
    const by = seat ?? principal;
    return batchesOf(batchIds).every((batch) => {
      if (twin.log.opsInBatch(batch).length > 0) return false;
      const ops = store.log.opsInBatch(batch);
      return ops.length > 0 && ops.every((op) => (op.author as Principal | undefined)?.id === by.id && (op.author as Principal).onBehalfOf?.id === by.onBehalfOf?.id);
    });
  };
  /** Asked of the head as it is, for a change of the seat's own made since: whether it may be taken back, in words of nothing else there. */
  const ownMayUndo = (batchIds: unknown, other: Principal): unknown => {
    const may = (store as unknown as Judging).mayUndoHere(batchIds, other);
    return may.ok || (may.check && !may.check.ok && may.check.reason === "missing") ? may : { ok: false, refusal: { mutation: "undo", wouldNeed: [], message: "This can no longer be taken back." } };
  };
  /**
   * A SEAT TAKES BACK A CHANGE: one of its own made since what was
   * published, done at the head as there, refused in words of nothing but
   * it, and told as what was published (`asPublished`); any other judged
   * over what was published and done at the head (`landed`).
   */
  const takenBack = (twin: Judging, method: "undo" | "redo", batchIds: unknown, options?: object): unknown => {
    if (!ownSince(twin, batchIds, (options as { readonly author?: Principal } | undefined)?.author)) return landed(twin, method, [batchIds, options]);
    let done: Done;
    try {
      done = (store as unknown as Judging)[method](batchIds, { ...options, batch: (options as { readonly batch?: string } | undefined)?.batch ?? `undo:${globalThis.crypto.randomUUID()}`, [PUBLISHING.atHead!]: true });
    } catch (error) {
      if (saysOnlyOfItsOwn(error)) throw error;
      throw tooLate();
    }
    // A redo is the undo of an undo.
    const redoes = method === "redo" || batchesOf(batchIds).every((batch) => (store.log.opsInBatch(batch) as readonly Operation[]).every((op) => op.undoes !== undefined));
    // An op of the head's, by its batch and its place in it: how the seat was told it.
    const nameOf = (id: string): string | undefined => {
      const op = store.log.get(id);
      return op ? `${op.batch}:${store.log.opsInBatch(op.batch).findIndex((one) => one.id === id)}` : undefined;
    };
    return asPublished(done, now().graph as never, twin.violations, seqOf(now()), nameOf, redoes ? "Redo a change" : "Undo a change");
  };
  /**
   * A READER'S CHANGE: judged over what was published — who may, what it
   * names and whether that is there, its own rules — and refused there in
   * those words; then done at the head, as the head does it (a count read
   * there counts what landed since), and refused there in words that say
   * nothing of what waits to be published. Its answer is the one judged.
   */
  const landed = (twin: Judging, method: "applyAll" | "undo" | "redo", given: unknown[]): unknown => {
    // Under a batch of its own, minted apart from the store's count, unless the call names one: the head's next would say how many came before it.
    const options = (given[1] ?? {}) as { readonly batch?: string; readonly admit?: (planned: unknown) => void };
    // The host's caps are asked once, of what the head would keep, and its answer is its own: a cap says nothing of what is waiting to be published.
    const { admit, ...judgedOptions } = options;
    let capped: unknown;
    const admitted = admit ? { admit: (planned: unknown) => { try { admit(planned); } catch (error) { capped = error; throw error; } } } : {};
    const args = [given[0], { ...judgedOptions, batch: options.batch ?? `batch:${globalThis.crypto.randomUUID()}` }, ...given.slice(2)];
    const asMade = [args[0], { ...(args[1] as object), ...admitted, [PUBLISHING.atHead!]: true }, ...args.slice(2)];
    const own = store as unknown as Judging;
    // At one instant, so what an act stamps with the time is the same over both readings and at the head.
    const instant = own.now();
    const held = [own, twin].map((one) => [one, one.now] as const);
    for (const [one] of held) (one as { now: () => string }).now = () => instant;
    try {
      // Refused over what was published, in its own words.
      const there = twin.rehearsal()[method](...args);
      let made: Done;
      try {
        made = own[method](...asMade);
      } catch (error) {
        if (capped !== undefined && error === capped) throw error;
        throw tooLate();
      }
      // Its answer as judged, under its batch, the ids it minted as the head holds them; each op named within it, never by the head's count, nor placed by it (its seq is where it would stand in what was published).
      // Not a person made over what was published where the head made none: the head's is the one there is.
      const makesPerson = (op: Operation) => op.primitives.every((one) => one.op === "add-node" && Object.hasOwn(one.node, "$seat"));
      const judgedAnswer = made.ops.some(makesPerson) ? there : { ...there, ops: there.ops.filter((op) => !makesPerson(op)) };
      const answer = renamed(judgedAnswer, made);
      return { ...answer, batch: made.batch, ops: answer.ops.map((op, at) => ({ ...op, id: `${made.batch}:${at}`, batch: made.batch })) };
    } finally {
      for (const [one, now] of held) (one as { now: () => string }).now = now;
    }
  };
  /*
   * WHICH CHANGE IT IS SERVED, AS A NUMBER (`version`): one that moves when
   * what it is served moves — a publish, the clock, the day, anything the
   * store tells that is not a change — and never with a change only the
   * head holds.
   */
  let said: { readonly at: number; readonly through: string; readonly tells: number; readonly n: number } | undefined;
  // Each time the store tells something that is no change — the clock, the day, a read beside the graph — counted as it is told.
  let tells = 0;
  let hearing = false;
  const version = (): number => {
    const own = store as unknown as Judging;
    if (!hearing) {
      hearing = true;
      store.subscribe(((_diff: unknown, ops: readonly Operation[]) => void (ops.length === 0 && tells++)) as never);
    }
    const at = own.version;
    if (said?.at === at) return said.n;
    // Where it is served through, and the op before it: what a publish, or one undone, moves.
    const seq = seqOf(now());
    const through = `${seq}:${seq > store.log.horizon ? (store.log.opsFrom(seq - 1)[0]?.id ?? "") : ""}`;
    const moved = said === undefined || said.through !== through || said.tells !== tells;
    said = { at, through, tells, n: (said?.n ?? 0) + (moved ? 1 : 0) };
    return said.n;
  };
  const view = new Proxy(head, {
    get(target, prop) {
      switch (prop) {
        case "subscribe":
          return subscribe;
        case "version":
          return version();
        case "seenBy":
          // Asked of the seat's view at the head, so another seat's is bounded by this one's sight, and served what was published, as this one is.
          return (other: Principal, options?: SeenOptions) => (head as unknown as { seenBy(other: Principal, options?: SeenOptions): unknown }).seenBy(other, { ...options, as: "published" });
        case "seenFor":
          return principal;
        case "findings":
          return bound(sighted(), prop);
        // Whether the seat sees a record: only one it is served now.
        case "sees":
          return (other: Principal, id: string) => (acting.sees!(judged() as never) as (other: Principal, id: string) => boolean)(other, id) && (served().of === store || (view as unknown as Viewed).graph.has(id));
        default:
          if (PUBLISHED_READS.has(prop)) return bound(now(), prop);
          return Object.hasOwn(acting, prop) ? acting[prop]!((JUDGED.has(prop) ? judged() : store) as never) : bound(target, prop);
      }
    },
  });
  keepSeat(views, key, view);
  (PUBLISHING.sighted ??= new WeakSet()).add(view);
  // What its suggestion is judged and told on: a rehearsal of what its calls are judged on, over what was published.
  REHEARSED.set(view, () => {
    const on = judged();
    return on === store ? undefined : (on as Judging).rehearsal();
  });
  markSeat(view, store, principal);
  return view as T;
}

PUBLISHING.served = servedBehind as never;
PUBLISHING.rehearsalOf = (view) => REHEARSED.get(view)?.();
// The view a reader's call on the store is answered by: its own, where what it is served is behind the head (`Store.judgedBehind`).
PUBLISHING.judging = (store, principal) => {
  const view = (store as unknown as { seenBy(principal: Principal): { readonly servedSeq: number } }).seenBy(principal);
  return PUBLISHING.sighted?.has(view) && view.servedSeq < (store as unknown as Held).log.length ? view : undefined;
};
PUBLISHING.act = (held, declared) => (publishes((held as Held).publishing) && !(held as Held).past && !declared.has(NAME) ? (act() as never) : undefined);
PUBLISHING.verdict = (held, principal) => {
  const refusal = publishRefusal((held as Held).publishing, principal);
  return refusal ? { ok: false, refusal } : { ok: true };
};
PUBLISHING.seq = (held, at) => {
  const { publishing, log } = held as Held;
  if (!publishes(publishing)) return undefined;
  return at === undefined ? publishedSeqOf(log) : standingPublishes(log, at, 1)[0];
};
/*
 * THE PUBLISHED SEQS BEFORE `at` READERS MAY BE SERVED: the one standing
 * there, which undoing every publish in the tail goes back to, and the one
 * each publish op from `at` on goes through — undone ones too, since an
 * undo of the undo brings it back. A checkpoint at `at` keeps the app as it
 * stood at each (`Epoch.published`), so the horizon is never held at one.
 */
PUBLISHING.behind = (held, at) => {
  const { publishing, log } = held as Held;
  if (!publishes(publishing)) return [];
  const seqs = new Set(standingPublishes(log, at, 1));
  for (const op of log.all()) if (op.seq >= at && op.publishedThrough !== undefined) seqs.add(op.publishedThrough);
  return [...seqs].filter((seq) => seq < at).sort((a, b) => a - b);
};
PUBLISHING.op = publishOp;
/*
 * NOT A PUBLISH WHOSE PREDECESSOR IS BEHIND THE UNDO HORIZON (FR-23).
 * Undoing a publish takes readers back to the one before, served as the
 * app stood then; a past behind the horizon no longer folds from the log,
 * and readers would be served the horizon instead — what the undo meant to
 * withdraw. A publish through an earlier seq the log holds takes back what
 * was published instead.
 */
PUBLISHING.undo = (log, ops, horizon) => {
  if (horizon.seq === 0) return undefined;
  const taking = new Set(ops.map((op) => op.id));
  const now = standingPublishes(log, Number.POSITIVE_INFINITY, 1)[0];
  const after = standingPublishes({ all: () => log.all().filter((op) => !taking.has(op.id)), undoneIds: () => log.undoneIds(), epochs: () => log.epochs() }, Number.POSITIVE_INFINITY, 1)[0];
  // Readers can be served it again where the log folds it, or where the checkpoint kept the app as it stood there.
  if (after === now || (after !== undefined && (after >= horizon.seq || horizon.published?.some((kept) => kept.seq === after)))) return undefined;
  return `Cannot undo this publish: what was published before it is behind the undo horizon at op ${horizon.seq}, so readers could not be served it again. Publish through an earlier change instead.`;
};
