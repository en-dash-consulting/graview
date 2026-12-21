import { type AnySchema, type Operation, type Principal, type Store, isUnset, movedElsewhere, readsSightClock, recordsOf } from "@graview/core";
import { pastOf } from "@graview/core/past";
import type { Held, Sight } from "./sockets.js";
import type { LivePeer } from "./shape.js";
import type { Wire } from "./wire.js";

/*
 * WHAT EACH PAGE HOLDS (Graview HQ feature:f-sights-say-a-control-plane):
 * the records a socket was last served, folded on with what it is sent,
 * and weighed after a push against what its seat is served now. Moved whole
 * from `liveProtocol`'s closure as `pagesHeldOf`, which it makes once.
 */

/** What weighing one seat's pages after one push reads: worked out once a seat, however many tabs it has open. */
export interface Weighing {
  readonly sighted: boolean;
  readonly epoch: number;
  /** The fields the seat is served of a record now, or undefined when it is not served it. */
  readonly now: (id: string) => string | undefined;
  readonly all: () => Held;
  readonly served: () => readonly Operation[];
  /** What the seat was served just before the ops, read from the app as it stood then; undefined where that cannot be read. */
  readonly before: () => Held | undefined;
}

/** `liveProtocol`'s record of what each page holds, over its store and wire: kept in memory with the sockets, as long as the protocol. */
export function pagesHeldOf<S extends AnySchema>({ store, wire }: { readonly store: Store<S>; readonly wire: Wire<S> }) {
  /*
   * WHAT EACH PAGE HOLDS (Graview HQ feature:f-sights-say-a-control-plane):
   * the ids of the records its socket was last served, and the sight
   * clock's epoch then. A record leaves a seat's sight by an op on another
   * record (one it follows), by an op on itself that its served log says
   * nothing of, or by the sight clock alone, and no op served takes it off
   * the page. So after every push the page's records are weighed against
   * what the seat is served now, and a page that holds one it may no
   * longer see — or lacks one it now may — is sent the whole state again
   * (`reset`), never left holding it until it reloads. Kept in memory with
   * the socket; a socket this protocol has not served since it was made
   * (a host that wakes) is weighed against the app as it stood before the
   * ops (`pastOf`), and reset whenever that cannot be read.
   */
  const holds = new WeakMap<LivePeer, { ids: Held; epoch: number }>();
  const clockEpoch = (): number => (store as { sightClock?(): { readonly epoch: number } }).sightClock?.().epoch ?? 0;
  /*
   * Where a sight keeps fields, which fields each record came with, too: a
   * clock that moves a record from a sight that shows a field to one that
   * keeps it (or back) takes the field off the page with nothing written,
   * as it takes a record (Graview HQ feature:f-sights-say-a-control-plane).
   */
  const weighed = new WeakMap<object, boolean>();
  const weighsFields = (): boolean => {
    const policy = store.policy;
    if (!policy) return false;
    let weighs = weighed.get(policy);
    if (weighs === undefined) weighed.set(policy, (weighs = policy.sees?.some((one) => one.fields !== undefined || (one.hide?.length ?? 0) > 0) === true));
    return weighs;
  };
  const fieldsOf = (node: object): string => (weighsFields() ? Object.keys(node).sort().join("\u0000") : "");
  const heldOf = (nodes: readonly { readonly id: string }[]): Held => new Map(nodes.map((node) => [node.id, fieldsOf(node)]));
  const holding = (peer: LivePeer, nodes: readonly { readonly id: string }[]): void => {
    holds.set(peer, { ids: heldOf(nodes), epoch: clockEpoch() });
  };
  /** Whether a page holds exactly these records, each with the fields it is served. */
  const same = (held: Held, served: Held): boolean => held.size === served.size && [...served].every(([id, fields]) => held.get(id) === fields);
  /** The ids these ops touch: records added, removed, written, and both ends of a link. */
  const touchedBy = (ops: readonly Operation[]): Set<string> => {
    const ids = new Set<string>();
    for (const op of ops) {
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node" || primitive.op === "remove-node") ids.add(primitive.node.id);
        else if (primitive.op === "patch-node" || primitive.op === "splice-text") ids.add(primitive.id);
        else {
          ids.add(primitive.edge.from);
          ids.add(primitive.edge.to);
        }
      }
    }
    return ids;
  };
  /** A page that held `before`, with what it was served of the ops folded on: the records it holds now, and their fields. */
  const folded = (before: Held, served: readonly Operation[]): Held => {
    const ids = new Map(before);
    const fields = weighsFields();
    for (const op of served) {
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node") ids.set(primitive.node.id, fieldsOf(primitive.node));
        else if (primitive.op === "remove-node") ids.delete(primitive.node.id);
        else if (fields && (primitive.op === "patch-node" || primitive.op === "splice-text")) {
          const was = ids.get(primitive.id);
          if (was === undefined) continue;
          const now = new Set(was === "" ? [] : was.split("\u0000"));
          if (primitive.op === "splice-text") now.add(primitive.field);
          else
            for (const [field, value] of Object.entries(primitive.after)) {
              if (isUnset(value)) now.delete(field);
              else now.add(field);
            }
          ids.set(primitive.id, [...now].sort().join("\u0000"));
        }
      }
    }
    return ids;
  };
  const weighingOf = (seat: Principal, ops: readonly Operation[], key: string | undefined, sight: Sight | undefined): Weighing => {
    const kept = key !== undefined ? (sight?.weighs.get(key) as Weighing | undefined) : undefined;
    if (kept) return kept;
    const sighted = wire.sighted(seat) && wire.servedSeq(seat) === store.log.length;
    const seen = sighted ? wire.seenFor(seat) : undefined;
    let all: Held | undefined;
    let served: readonly Operation[] | undefined;
    let before: { value: Held | undefined } | undefined;
    const made: Weighing = {
      sighted,
      epoch: clockEpoch(),
      now: (id) => {
        const node = seen?.graph.getNode(id);
        return node === undefined ? undefined : fieldsOf(node);
      },
      all: () => (all ??= seen ? heldOf(seen.snapshot().nodes) : new Map()),
      served: () => (served ??= ops.length > 0 ? wire.shown(seat, ops) : []),
      before: () => {
        if (!before) {
          try {
            before = { value: heldOf(pastOf(store as never, ops[0]!.seq).seenBy(seat).snapshot().nodes) };
          } catch {
            before = { value: undefined };
          }
        }
        return before.value;
      },
    };
    if (key !== undefined) sight?.weighs.set(key, made);
    return made;
  };
  /** Whether an op on these records can move the sight of records it never touched, or the clock moved sight: asked once a push. */
  const movesUntouched = (ops: readonly Operation[], sight: Sight | undefined): { readonly touched: ReadonlySet<string>; readonly elsewhere: boolean; readonly clocked: boolean; readonly farMoves: boolean } => {
    const kept = sight?.weighs.get("\u0000push") as ReturnType<typeof movesUntouched> | undefined;
    if (kept) return kept;
    const touched = touchedBy(ops);
    const records = recordsOf(store.log);
    const touchedKinds = new Set([...touched].flatMap((id) => store.graph.getNode(id)?.kind ?? records.kindOf(id) ?? []));
    const moving = movedElsewhere(store.policy);
    const elsewhere = moving.some(({ by }) => (by === "any" ? touched.size > 0 : by.some((kind) => touchedKinds.has(kind))));
    const made = { touched, elsewhere, clocked: readsSightClock(store.policy), farMoves: moving.length > 0 };
    sight?.weighs.set("\u0000push", made);
    return made;
  };
  return { holds, holding, same, folded, weighingOf, movesUntouched };
}
