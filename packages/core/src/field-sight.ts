/**
 * `@graview/core/field-sight` — A SIGHT THAT HIDES A FIELD, NOT ONLY A KIND
 * (Roadmap f-field-sight).
 *
 * A sight said who sees the records of a kind: a role saw a whole record or
 * none of it, so a roster where parents see every player's name and not
 * their phone number could not be said. A sight may now say `hide: [...]`,
 * or `fields: [...]` as an allow list, and SIGHTS ADD UP: a role is shown a
 * field of a record when any sight that shows it that record shows that
 * field. A field kept from a seat is kept by the seat view itself — the
 * record it is served, the log, an answer, a search, a name, a form — and
 * the seat may not write it: the write is refused as an argument the act
 * does not take, whatever it held and whatever was written.
 *
 * Loaded, it fills in `FIELD_SIGHT` and teaches the store; until it is, a
 * sight with `hide` or `fields` shows nothing (it fails closed). A host
 * that serves seats loads it — `@graview/ship`'s server entry
 * imports it, a page that holds its whole store imports it once — and a page whose host served it its
 * seat's records already (`openRemote`) does not need to: the fields were
 * never sent. Apart from `@graview/core` so a hosted page carries none of
 * it up front.
 */
import { MARKS } from "./graph/archived.js";
import { withPlacePoints } from "./place-points.js";
import { isUnset, type Primitive } from "./graph/primitives.js";
import type { AnyGraphNode, GraphNodeBase, GraphReader } from "./graph/types.js";
import { nameKey, refusalFor, type RefResolution } from "./labels.js";
import { argumentsTaken } from "./mutations/define-mutation.js";
import { InvalidArguments } from "./mutations/invalid-arguments.js";
import type { NodeRefArg } from "./mutations/node-ref.js";
import { serveAlong } from "./ops/served.js";
export { withoutKeptFields } from "./ops/kept-fields.js";
import type { Operation } from "./ops/types.js";
import type { GraphFinding } from "./validate-graph.js";
import type { Violation } from "./invariants/types.js";
import { keptOf, withoutKeptFields } from "./ops/kept-fields.js";
import { namesUnseen, whole, withhold, type SeatLens } from "./ops/withheld.js";
import { actingAs, boundPersonOf, grantsTo, isBounded, isSystem, ownAccountOf, ownsId, seatedIn, seatsOf } from "./permissions/policy.js";
import { servedOwn } from "./served-touches.js";
import { markSeat, seatOf } from "./seat-of.js";
import { readsPublished, type Publishing } from "./publish.js";
import { seenBy } from "./seen.js";
import { admitsSeat, FIELD_SIGHT, heldAsOwner, linksJudgedEach, meetsHeld, ownLinksJudgedThere, partialSight, recordsOf, sightOptions, type FieldsKept, type Records, type SeesOptions } from "./permissions/sight.js";
import type { Policy, Principal, Sight } from "./permissions/types.js";
import { labelOf } from "./schema/define-node.js";
import type { AnySchema } from "./schema/schema.js";
import type { Judged } from "./permissions/sight.js";
import { Store } from "./store.js";

/** The edges a graph can be asked about, to say what is joined to whom. */
interface Joined {
  out(id: string, kind?: string): readonly { readonly id: string }[];
  in(id: string, kind?: string): readonly { readonly id: string }[];
}

type Node = { readonly id: string; readonly kind: string };

const partial = partialSight;

const PARTIAL = new WeakMap<object, ReadonlySet<string>>();

/** The kinds some sight shows only some fields of: the only kinds a field is ever kept from. */
export function partialKinds(policy: Policy | undefined): ReadonlySet<string> {
  const sees = policy?.sees ?? [];
  let kinds = PARTIAL.get(sees);
  if (!kinds) PARTIAL.set(sees, (kinds = new Set(sees.flatMap((sight) => (partial(sight) ? sight.kinds : [])))));
  return kinds;
}

/** Whether one sight shows a principal one record — its kind, its roles, and with `own` or `via`, theirs — as `sees` judges it. */
/** The sight clock a judgment of fields reads, and the kinds turned off, as `sees` reads them (`sightOptions`). */
type Clock = Pick<SeesOptions, "now" | "timeZone" | "turnedOff">;

function showing(policy: Policy, principal: Principal, node: Node, graph: Joined, records?: Pick<Records, "creatorOf">, linksJudged = false, clock: Clock = {}): (sight: Sight) => boolean {
  const acting = actingAs(principal);
  const me = ownAccountOf(principal) === undefined ? undefined : acting.id;
  const mine = (other: { readonly id: string }) => ownsId(principal, other.id);
  // The owner held on this kind is shown it only by a sight that binds them, and never for having made it, as `sees` says.
  const bound = heldAsOwner(policy, principal, node.kind);
  return (sight) => {
    if (!sight.kinds.includes(node.kind) || !grantsTo(sight, acting) || !admitsSeat(sight, principal) || (bound && sight.owner !== "bound")) return false;
    // What the record holds (`where`, `unless`, `follows`, `mine`) and the clock, as `sees` reads them.
    if (!meetsHeld(policy, acting, sight, node, graph as never, { records, linksJudged, ...clock })) return false;
    if (!sight.own && !sight.via) return true;
    if (me === undefined) return false;
    // Its link to the seat's own record judged by the host that served it, as `sees` reads it (`ownLinksJudgedThere`).
    if (linksJudged) return true;
    return sight.via
      ? graph.out(node.id, sight.via).some(mine) || graph.in(node.id, sight.via).some(mine)
      : mine(node) || graph.out(node.id).some(mine) || graph.in(node.id).some(mine) || (!bound && records?.creatorOf(node.id) === me);
  };
}

/**
 * WHICH FIELDS OF A RECORD IT SEES a principal may not: a test that says
 * yes of a field kept from it, or undefined when it sees every field. A
 * field is shown when any sight that shows the principal the record shows
 * it, so one sight with neither `fields` nor `hide` shows them all.
 */
export function fieldsKept(
  policy: Policy | undefined,
  principal: Principal,
  node: Node,
  graph: Joined,
  records?: Pick<Records, "creatorOf">,
  linksJudged = false,
  /** Whether the host that served the record said it is the seat's own (`servedOwn`): read only where its links were judged there. */
  own = false,
  /** The sight clock its time tests are judged at, and the kinds turned off (`sightOptions`): without it, a sight that reads the clock shows no field. */
  clock: Clock = {},
): ((field: string) => boolean) | undefined {
  if (!policy?.sees?.length || isSystem(principal) || !partialKinds(policy).has(node.kind)) return undefined;
  const shown = policy.sees.filter(showing(policy, principal, node, graph, records, false, clock));
  const keeps = keptBy(shown);
  if (!linksJudged || keeps === undefined) return keeps;
  /*
   * Its links to the seat's own judged by the host that served it
   * (`ownLinksJudgedThere`): an `own`, `via` or `mine` sight showed it
   * there only if the record is the seat's. Where no other sight shows it,
   * it is; where the host said it is (`own`, `servedOwn`), it is; where
   * another sight shows it, it is if the host served a field that sight
   * keeps. A host before it says none: there the seat's own record whose
   * every such field is unset is judged kept, which shows nothing, and a
   * write to such a field is refused here though the host would take it
   * (Graview HQ feature:f-served-own-record-marker).
   */
  const linked = keptBy(policy.sees.filter(showing(policy, principal, node, graph, records, true, clock)));
  if (shown.length === 0 || own) return linked;
  return Object.keys(node).some((field) => !MARKS.has(field) && field !== "id" && field !== "kind" && keeps(field)) ? linked : keeps;
}

/** The fields the sights that show a record keep of it: undefined when one shows them all. */
function keptBy(shown: readonly Sight[]): ((field: string) => boolean) | undefined {
  if (shown.some((sight) => !partial(sight))) return undefined;
  return (field) => !MARKS.has(field) && !shown.some((sight) => (sight.fields === undefined || sight.fields.includes(field)) && !sight.hide?.includes(field));
}

/**
 * THE FIELDS OF EACH RECORD ONE SEAT MAY NOT SEE, as the store judges them
 * now; undefined when no sight shows only some fields. A record no log has
 * made yet is judged the asking seat's own, as it will be once it makes it.
 */
export function keptFrom(store: Judged, principal: Principal): FieldsKept | undefined {
  const kinds = isSystem(principal) ? undefined : partialKinds(store.policy);
  if (!kinds?.size) return undefined;
  return (node) => {
    if (!kinds.has(node.kind)) return undefined;
    const records = recordsOf(store.log);
    const maker = { creatorOf: (id: string) => records.creatorOf(id) ?? (id === node.id && !store.graph.getNode(id) ? actingAs(principal).id : undefined) };
    // The seat as it is bound now (`seatedIn`), asked of each record: a binding taken back keeps what it kept before.
    const seated = seatedIn(store.graph, principal);
    if (!isBounded(seated)) {
      const linksJudged = ownLinksJudgedThere(store, seated);
      return fieldsKept(store.policy, seated, node, store.graph, maker, linksJudged, linksJudged && servedOwn(store)?.has(node.id) === true, sightOptions(store));
    }
    // Bounded by another seat's sight: a field kept from either is kept (Graview HQ feature:f-seat-bounded-by-another-seat). What the host said is the seat's own is the seat's, not the bound's.
    const judged = linksJudgedEach(store, seated) as readonly boolean[];
    const clock = sightOptions(store);
    const each = seatsOf(seated).flatMap((seat, at) => fieldsKept(store.policy, seat, node, store.graph, maker, judged[at] === true, at === 0 && judged[0] === true && servedOwn(store)?.has(node.id) === true, clock) ?? []);
    return each.length === 0 ? undefined : (field: string) => each.some((keeps) => keeps(field));
  };
}

/**
 * WHICH OF THE RECORDS ONE SEAT IS SERVED ARE ITS OWN, WHERE ITS PAGE
 * CANNOT SAY (Graview HQ feature:f-served-own-record-marker): the ids of
 * the records a sight that keeps some of their fields from others shows
 * this seat because they are its own (`own`, `via`, `mine`), judged as
 * `fieldsKept` judges them. Asked only where the page cannot read the
 * seat's links (`ownLinksJudgedThere`): the seat is served neither its own
 * record nor the person it is bound to. Undefined where no such sight
 * shows the seat a kind, or it is served its own record: its page reads
 * its links itself. Empty for a reader of an app that publishes, which
 * holds what was published, whatever was published. A record that is not the seat's is never
 * named, nor one whose fields the page would judge otherwise than the
 * host when told it is the seat's (`judgedAsOwn`).
 */
export function ownServedTo(store: Judged & { readonly graph: { nodesOfKind?(kind: string): readonly Node[] } }, principal: Principal): string[] | undefined {
  const policy = store.policy;
  // Not for a seat bounded by another's sight: which records are the member's own is no part of what both see, and its page judges without it (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (!policy?.sees?.length || isSystem(principal) || isBounded(principal)) return undefined;
  const seated = seatedIn(store.graph, principal);
  const acting = actingAs(seated);
  const kinds = partialKinds(policy);
  const linking = policy.sees.filter((sight) => (sight.own || sight.via !== undefined || sight.mine !== undefined) && sight.kinds.some((kind) => kinds.has(kind)) && grantsTo(sight, acting) && admitsSeat(sight, seated));
  if (linking.length === 0 || acting.id === undefined || ownAccountOf(acting) === undefined || !store.graph.nodesOfKind) return undefined;
  // What the seat is served, as it is served it.
  const seen = seenBy(store as never, principal) as unknown as Judged;
  const served = (id: string): boolean => seen.graph.getNode(id) !== undefined;
  const bound = boundPersonOf(seated);
  if (served(acting.id) || (bound !== undefined && served(bound))) return undefined;
  // A reader of an app that publishes holds what was published, which the links read now may not be: it is told none, ever, so nothing it is told moves with the head.
  if (readsPublished((store as { readonly publishing?: Publishing }).publishing, principal)) return [];
  const records = recordsOf(store.log);
  const clock = sightOptions(store);
  const own: string[] = [];
  for (const kind of new Set(linking.flatMap((sight) => sight.kinds.filter((one) => kinds.has(one))))) {
    for (const node of store.graph.nodesOfKind(kind)) {
      const shows = showing(policy, seated, node, store.graph, records, false, clock);
      if (linking.some((sight) => sight.kinds.includes(kind) && shows(sight)) && served(node.id) && judgedAsOwn(policy, seated, node, store.graph, records, clock)) own.push(node.id);
    }
  }
  return own;
}

/**
 * Whether a page that reads every sight on the seat's links as holding
 * (`fieldsKept`'s `linked`) keeps the fields of a record the host keeps:
 * only then is the record named the seat's own. Where two such sights
 * show it different fields and only one holds, the page would show more
 * than the host, and is told nothing, judging as it did before. Asked of
 * every field a sight of the kind names, and of one no sight names.
 */
function judgedAsOwn(policy: Policy, seated: Principal, node: Node, graph: Joined, records: Pick<Records, "creatorOf">, clock: Clock): boolean {
  const sees = policy.sees ?? [];
  const host = keptBy(sees.filter(showing(policy, seated, node, graph, records, false, clock)));
  const page = keptBy(sees.filter(showing(policy, seated, node, graph, records, true, clock)));
  if (host === undefined || page === undefined) return host === page;
  const named = new Set(sees.flatMap((sight) => (sight.kinds.includes(node.kind) ? [...(sight.fields ?? []), ...(sight.hide ?? [])] : [])));
  return [...named, "\u0000unnamed"].every((field) => host(field) === page(field));
}

/**
 * A SEAT'S LENS, KEEPING WHAT ITS SIGHT KEEPS OF A RECORD: the record it is
 * served without those fields, as though it had none — a field its kind
 * requires too, served withheld (Graview HQ
 * feature:f-sights-say-a-control-plane).
 */
function fieldLens(base: SeatLens, store: Judged, principal: Principal): SeatLens {
  const kept = keptFrom(store, principal);
  if (!kept) return base;
  return lensKeeping(base, kept, (id) => store.graph.getNode(id) as Node | undefined);
}

/** A seat's lens keeping the fields `kept` says of each record, the log served it as `redactKept` serves it: what an app served through its port redacts a page of history with (`FIELD_SIGHT.keeping`). */
function lensKeeping(base: SeatLens, kept: FieldsKept, getNode: (id: string) => Node | undefined): SeatLens {
  // The same record kept the same way is the same object, so a view read twice is equal by identity.
  const stripped = new WeakMap<object, { readonly key: string; readonly node: unknown }>();
  const strip = <N extends Node>(node: N | undefined): N | undefined => {
    const keeps = node && kept(node);
    if (!node || !keeps) return node;
    const without: string[] = [];
    for (const field in node) {
      if (!Object.hasOwn(node, field) || field === "id" || field === "kind" || !keeps(field)) continue;
      without.push(field);
    }
    if (without.length === 0) return node;
    const key = without.join("\u0000");
    const held = stripped.get(node);
    if (held?.key === key) return held.node as N;
    const out = Object.fromEntries(Object.entries(node).filter(([field]) => !without.includes(field))) as N;
    stripped.set(node, { key, node: out });
    return out;
  };
  const lens: SeatLens = {
    ...base,
    served: (node) => strip(base.served(node)),
    servedWith: (node, writer) => strip(base.servedWith(node, writer)),
    shows: (id) => {
      if (!base.shows(id)) return false;
      const node = getNode(id);
      return !node || strip(base.served(node)) !== undefined;
    },
    kept,
    redact: (ops) => redactKept(ops, lens),
    // A lens pinned anew is made by the seat view, and kept there already; a pinned one is itself.
    pin: () => {
      const one = base.pin?.();
      return !one || one === base ? lens : one;
    },
  };
  return lens;
}

/** Whether an op adds or removes a record some of whose fields the seat may not see, or writes such a field. */
function touchesKept(op: Operation, lens: SeatLens): boolean {
  const asks = (op.suggests ?? []).some((call) => {
    const args = call.args as Record<string, unknown>;
    const kept = typeof args["id"] === "string" ? keptOf(lens, args["id"]) : undefined;
    return kept !== undefined && Object.keys(args).some((key) => key !== "id" && kept(key));
  });
  return asks || op.primitives.some((primitive) => {
    if (primitive.op === "add-node" || primitive.op === "remove-node") return lens.kept!(primitive.node) !== undefined;
    if (primitive.op !== "patch-node" && primitive.op !== "splice-text") return false;
    const kept = keptOf(lens, primitive.id);
    return kept !== undefined && (primitive.op === "splice-text" ? kept(primitive.field) : Object.keys(primitive.after).some(kept));
  });
}

/**
 * WHETHER AN OP'S SENTENCE READ A FIELD THE SEAT MAY NOT SEE: a label or a
 * `describe` that reads one ("Call 555 0101") carries the value in words.
 * The op says which fields its sentence read (`<id>#<field>` in
 * `described`), and which its lineage's basis read ("Both have the code
 * 7731", `lineage.read`, and an undo's `undoneLineage.read`), so such an
 * op is withheld whatever the field held.
 */
const quotesKept = (op: Operation, lens: SeatLens): boolean =>
  [...(op.described ?? []), ...(op.lineage?.read ?? []), ...(op.undoneLineage?.read ?? [])].some((entry) => {
    const at = entry.lastIndexOf("#");
    return at > 0 && keptOf(lens, entry.slice(0, at))?.(entry.slice(at + 1)) === true;
  });

/**
 * THE LOG AS A SEAT WHOSE SIGHT KEEPS FIELDS IS SERVED IT: each op judged
 * where it stood (`serveAlong`), record by record — no record is passed as
 * it is, since one it sees may still hold a field it may not. An op that
 * adds or removes a record with a kept field, writes one, or whose sentence
 * read one is withheld (FR-16) with what the seat may see of it: whether
 * the record had a value or not, the seat is served the same. Its own ops
 * are served whole, as written: what it wrote it may see.
 */
function redactKept(ops: readonly Operation[], lens: SeatLens): Operation[] {
  const judge = { served: (node: AnyGraphNode, writer: (field: string) => string | undefined) => lens.servedWith(node, writer), edgeClean: (edge: object) => !namesUnseen(edge, lens.sees) };
  const along = lens.timeline ? serveAlong(ops, lens.timeline, judge) : ops.map((op) => ({ op, primitives: withhold(op, lens).primitives, faithful: false }));
  return along.map(({ op, primitives, faithful }) => {
    const served = withoutKeptFields(primitives, lens);
    const own = lens.actor !== undefined && actingAs(op.author as Principal).id === lens.actor;
    const plain = faithful && served.length === primitives.length && served.every((one, at) => one === primitives[at]) && (own || (!touchesKept(op, lens) && !quotesKept(op, lens)));
    return (!op.withheld && plain ? whole(op, lens, served) : undefined) ?? withhold(op, lens, served);
  });
}

/** "does not take "phone"; it takes "id", "name"" — said as an act says an argument it does not take. */
const doesNotTake = (stray: readonly string[], takes: readonly string[]): string =>
  `does not take ${stray.map((key) => `"${key}"`).join(", ")}; it takes ${takes.length > 0 ? takes.map((key) => `"${key}"`).join(", ") : "nothing"}`;

/** A reader whose records of the given kinds say which of their fields were read, once `quoting()` says to listen. */
function quoting<N extends GraphNodeBase>(inner: GraphReader<N>, kinds: ReadonlySet<string>): { reader: GraphReader<N>; listen(): string[] } {
  const read: string[] = [];
  let listening = false;
  const told = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(told);
    const node = value as N | undefined;
    if (!node || typeof node !== "object" || !kinds.has(node.kind)) return value;
    return new Proxy(node, {
      get(target, field, receiver) {
        const said = `${target.id}#${String(field)}`;
        if (listening && typeof field === "string" && field !== "id" && field !== "kind" && !read.includes(said)) read.push(said);
        return Reflect.get(target, field, receiver);
      },
    });
  };
  const reader = new Proxy(inner, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? (...args: unknown[]) => told((value as (...args: unknown[]) => unknown).apply(target, args)) : value;
    },
  });
  return {
    reader,
    listen: () => {
      listening = true;
      return read;
    },
  };
}

type Compiling = {
  readonly seen?: GraphReader<GraphNodeBase>;
  readonly keepUnchanged?: (value: unknown, field: string, node: object) => boolean;
  readonly check?: (primitives: readonly Primitive[], definition: { readonly name: string; readonly creates?: readonly string[]; readonly input: unknown }) => readonly string[];
};

/**
 * AN ACT AS ITS AUTHOR RUNS IT, under field sight: a write of a field the
 * author may not see is refused — asked before a write of the value the
 * field holds is let go as no change, so the refusal is the same whatever
 * it held — and a field it leaves unset is no write. And whatever the
 * author, its sentence says which fields it read.
 */
function compiling<O extends Compiling>(store: Store<AnySchema>, author: Principal | undefined, options: O): O {
  const kinds = partialKinds(store.policy);
  if (!kinds.size) return options;
  const kept = author && keptFrom(store as never, author);
  const { reader, listen } = quoting((options.seen ?? store.graph) as GraphReader<GraphNodeBase>, kinds);
  const given = options.keepUnchanged;
  return {
    ...options,
    seen: reader,
    keepUnchanged: (value: unknown, field: string, node: object) => given?.(value, field, node) === true || kept?.(node as Node)?.(field) === true,
    check(primitives, definition) {
      for (let at = primitives.length - 1; kept && at >= 0; at--) {
        const primitive = primitives[at]!;
        if (primitive.op !== "add-node" && primitive.op !== "patch-node" && primitive.op !== "splice-text") continue;
        const node = primitive.op === "add-node" ? primitive.node : store.graph.getNode(primitive.id);
        const keeps = node && kept(node as Node);
        if (!keeps) continue;
        // A splice is always a write: it has no value to leave unset.
        const fields = (primitive.op === "add-node" ? primitive.node : primitive.op === "splice-text" ? { [primitive.field]: primitive.inserted } : primitive.after) as Record<string, unknown>;
        const stray = Object.keys(fields).filter((field) => field !== "id" && field !== "kind" && keeps(field));
        if (stray.some((field) => !isUnset(fields[field]))) {
          throw new InvalidArguments(definition.name, [{ path: [], message: doesNotTake(stray, (argumentsTaken(definition) ?? []).filter((key) => !keeps(key))) }]);
        }
        // Left unset, it is no write: the record keeps what it holds.
        if (primitive.op === "patch-node") {
          const before = { ...primitive.before };
          const after = { ...primitive.after };
          for (const field of stray) delete before[field], delete after[field];
          if (Object.keys(after).length === 0) (primitives as Primitive[]).splice(at, 1);
          else (primitives as Primitive[])[at] = { op: "patch-node", id: primitive.id, before, after };
        }
      }
      return listen();
    },
  };
}

/**
 * A NAME AS THE SEAT READS IT: where its sight keeps a field, a record's
 * label is worked out from the record it is served, so a name that quotes
 * the field neither finds the record nor is said back.
 */
function resolvedFor(store: Store<AnySchema>, arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal: Principal, found: RefResolution): RefResolution {
  const kept = keptFrom(store as never, principal);
  if (!kept) return found;
  const seen = store.seenBy(principal).graph as unknown as GraphReader<AnyGraphNode>;
  const label = (id: string) => {
    const node = seen.getNode(id);
    return node ? labelOf(store.schema.tryDefinition(node.kind), node as never) : id;
  };
  const key = nameKey(given);
  const named = (id: string) => nameKey(label(id)).startsWith(key);
  if (found.ok) {
    if (found.by === "id") return { ...found, label: label(found.id) };
    return named(found.id) ? { ...found, label: label(found.id), by: nameKey(label(found.id)) === key ? "label" : "prefix" } : refusalFor(store.schema, arg, given, []);
  }
  const candidates = found.candidates.filter((one) => named(one.id)).map((one) => ({ ...one, label: label(one.id) }));
  if (candidates.length === 1) return { ok: true, id: candidates[0]!.id, label: candidates[0]!.label, by: nameKey(candidates[0]!.label) === key ? "label" : "prefix" };
  return refusalFor(store.schema, arg, given, candidates);
}

/*
 * LOADED, IT IS IN FORCE: the seat view keeps fields, an act refuses a
 * write of one, and a name is read as the seat reads it.
 */
FIELD_SIGHT.on = true;
FIELD_SIGHT.lens = fieldLens;
FIELD_SIGHT.keptFrom = keptFrom;
FIELD_SIGHT.keeping = lensKeeping;
FIELD_SIGHT.points = withPlacePoints;
const store = Store.prototype as unknown as {
  sighted(author: Principal | undefined): Compiling;
  resolveRef(arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal?: Principal): RefResolution;
};
const sighted = store.sighted;
store.sighted = function (this: Store<AnySchema>, author) {
  return compiling(this, author, sighted.call(this, author));
};
/*
 * WHAT NO LONGER FITS, AS THE SEAT MAY BE TOLD IT (Graview HQ
 * feature:f-sights-say-a-control-plane): a finding about a field the
 * seat's sight keeps on that record is not the seat's, and a repair on
 * such a record is served without what it would write or put back of a
 * kept field, as the record is. Judged here, where fields are judged, over
 * the seat view's own findings.
 */
const VIEWS = new WeakMap<object, object>();
function findingsKeptFrom(host: Store<AnySchema>, principal: Principal, findings: readonly GraphFinding[]): GraphFinding[] {
  const kept = keptFrom(host as never, principal);
  if (!kept) return [...findings];
  const strip = <N extends object>(node: N, keeps: (field: string) => boolean): N => Object.fromEntries(Object.entries(node).filter(([field]) => field === "id" || field === "kind" || !keeps(field))) as N;
  return findings.flatMap((finding) => {
    // The record as the store holds it, or, where it holds it no longer (a reader served what was published), as the finding's repair holds it.
    const held = finding.repair?.primitives.find((primitive): primitive is Extract<Primitive, { node: unknown }> => "node" in primitive && primitive.node.id === finding.id);
    const node = (host.graph.getNode(finding.id) as Node | undefined) ?? (held?.node as Node | undefined);
    // A record the store cannot judge is said of with none of what it held.
    if (!node && !finding.id.includes("->")) return finding.detail !== undefined || finding.repair ? [] : [finding];
    const keeps = node && kept(node);
    if (!keeps) return [finding];
    if (finding.detail !== undefined && keeps(finding.detail)) return [];
    if (!finding.repair) return [finding];
    const primitives = finding.repair.primitives.flatMap((primitive): Primitive[] => {
      if (primitive.op === "add-node" || primitive.op === "remove-node") return [{ ...primitive, node: strip(primitive.node, keeps) }];
      if (primitive.op === "patch-node") {
        const after = strip(primitive.after, keeps);
        return Object.keys(after).length === 0 ? [] : [{ ...primitive, before: strip(primitive.before, keeps), after }];
      }
      if (primitive.op === "splice-text") return keeps(primitive.field) ? [] : [primitive];
      return [primitive];
    });
    return primitives.length === 0 ? [] : [{ ...finding, repair: { ...finding.repair, primitives } }];
  });
}
/** A seat's view as the seat is served it here: its problems without what its sight keeps. */
function heldView(host: Store<AnySchema>, view: object, principal: Principal): object {
  if (view === host || partialKinds(host.policy).size === 0 || isSystem(principal)) return view;
  let held = VIEWS.get(view);
  if (!held) {
    held = new Proxy(view, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target) as unknown;
        if (prop === "findings" && typeof value === "function") return () => findingsKeptFrom(host, principal, (value as () => GraphFinding[]).call(target));
        return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
      },
    });
    VIEWS.set(view, held);
    // Whose view it is, as the view it wraps says (`seatOf`).
    const seat = seatOf(view as Store<AnySchema>);
    if (seat) markSeat(held, seat.store, seat.principal);
  }
  return held;
}
FIELD_SIGHT.held = (host, view, principal) => heldView(host as Store<AnySchema>, view, principal);

/** What of a call's answer `answerKeptFrom` reads and gives back: a preview's, a batch's or an apply's. */
type Answered = {
  readonly diff?: { readonly addedNodes: readonly Node[]; readonly removedNodes: readonly Node[]; readonly changedNodes: readonly { readonly before: Node; readonly after: Node; readonly fields: readonly string[] }[] };
  readonly primitives?: readonly Primitive[];
  readonly ops?: readonly Operation[];
  readonly intent?: string;
  readonly introduces?: readonly Violation[];
  readonly resolves?: readonly Violation[];
  readonly violationsAfter?: readonly Violation[];
};

/**
 * AN ACT'S ANSWER AS ONE SEAT MAY BE TOLD IT (Roadmap f-field-sight): what
 * a preview, a batch or an apply asked through the seat's view says of a
 * field the seat's sight keeps is no part of it — a record added, removed
 * or changed, a primitive, an op and what would take it back — and a
 * sentence that read one (`described`, or holding a kept value) is said by
 * the act's title. A problem about a record whose fields are kept from it
 * is said by its name alone, without what it found.
 */
function answerKeptFrom<A>(store: Store<AnySchema>, principal: Principal, answer: A, act?: string): A {
  const kept = isSystem(principal) ? undefined : keptFrom(store as never, principal);
  if (!kept || answer === null || typeof answer !== "object") return answer;
  const given = answer as Answered;
  const kinds = new Map<string, string>();
  const noted = (node: Node): void => void kinds.set(node.id, node.kind);
  for (const node of [...(given.diff?.addedNodes ?? []), ...(given.diff?.removedNodes ?? []), ...(given.diff?.changedNodes ?? []).map((change) => change.after)]) noted(node);
  for (const primitive of [...(given.primitives ?? []), ...(given.ops ?? []).flatMap((op) => [...op.primitives, ...(op.inverse ?? [])])]) if ("node" in primitive) noted(primitive.node as Node);
  const keepsOf = (id: string): ((field: string) => boolean) | undefined => {
    const kind = kinds.get(id) ?? (store.graph.getNode(id) as Node | undefined)?.kind;
    return kind === undefined ? undefined : kept({ id, kind });
  };
  // Every value a kept field held, in any record the answer says: a sentence holding one says it.
  const values = new Set<string>();
  const strip = <N extends Node>(node: N, keeps = kept(node)): N => {
    if (!keeps) return node;
    const out: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(node)) {
      if (field === "id" || field === "kind" || !keeps(field)) out[field] = value;
      else if ((typeof value === "string" && value.trim() !== "") || typeof value === "number") values.add(String(value).trim());
    }
    return out as N;
  };
  const side = (id: string, fields: Readonly<Record<string, unknown>>): Record<string, unknown> => {
    const keeps = keepsOf(id);
    return keeps ? strip({ id, kind: "", ...fields } as Node, keeps) : { ...fields };
  };
  const unsided = ({ id: _id, kind: _kind, ...fields }: Record<string, unknown>) => fields;
  const primitives = (list: readonly Primitive[]): Primitive[] =>
    list.flatMap((primitive): Primitive[] => {
      if (primitive.op === "add-node" || primitive.op === "remove-node") return [{ ...primitive, node: strip(primitive.node as Node) } as Primitive];
      if (primitive.op === "splice-text") return keepsOf(primitive.id)?.(primitive.field) ? [] : [primitive];
      if (primitive.op !== "patch-node" || !keepsOf(primitive.id)) return [primitive];
      const after = unsided(side(primitive.id, primitive.after));
      const before = unsided(side(primitive.id, primitive.before));
      return Object.keys(after).length === 0 ? [] : [{ op: "patch-node", id: primitive.id, before, after }];
    });
  const diff = given.diff && {
    ...given.diff,
    addedNodes: given.diff.addedNodes.map((node) => strip(node)),
    removedNodes: given.diff.removedNodes.map((node) => strip(node)),
    changedNodes: given.diff.changedNodes.flatMap((change) => {
      const before = strip(change.before);
      const after = strip(change.after);
      const fields = change.fields.filter((field) => Object.hasOwn(before, field) || Object.hasOwn(after, field));
      return fields.length === 0 ? [] : [{ before, after, fields }];
    }),
  };
  const made = given.primitives && primitives(given.primitives);
  const ops = given.ops?.map((op) => ({ ...op, primitives: primitives(op.primitives), ...(op.inverse ? { inverse: primitives(op.inverse) } : {}) }));
  const title = (name: string | undefined): string => {
    if (name === undefined) return "";
    try {
      return store.mutation(name).title ?? name;
    } catch {
      return name;
    }
  };
  const quotes = (sentence: string | undefined, described?: readonly string[]): boolean =>
    sentence !== undefined &&
    ((described ?? []).some((entry) => {
      const at = entry.lastIndexOf("#");
      return at > 0 && keepsOf(entry.slice(0, at))?.(entry.slice(at + 1)) === true;
    }) ||
      [...values].some((value) => sentence.includes(value)));
  /*
   * NO PROBLEM, TO A SEAT FROM WHOM A FIELD OF SOME RECORD IS KEPT: a rule
   * reads the whole record, so what it found says something of the field
   * however it is worded. Such a seat asks its view (`violations`), judged
   * over what it is served.
   */
  // Asked of the policy, never of every record: some sight that keeps a field reaches this seat (or one it is bounded by), or a record the answer says keeps one.
  const keepsAny = (): boolean =>
    seatsOf(principal).some((seat) => (store.policy?.sees ?? []).some((sight) => partial(sight) && grantsTo(sight, actingAs(seat)))) || [...kinds.keys()].some((id) => keepsOf(id) !== undefined);
  const problems = (list: readonly Violation[] | undefined): Violation[] | undefined => (list === undefined ? undefined : list.length === 0 || !keepsAny() ? [...list] : []);
  const out: Record<string, unknown> = { ...(answer as object) };
  if (diff) out["diff"] = diff;
  if (made) out["primitives"] = made;
  if (ops) out["ops"] = ops.map((op) => (quotes(op.intent, op.described) ? { ...op, intent: title(op.mutation?.name) || op.intent } : op));
  if (quotes(given.intent, ops?.flatMap((op) => op.described ?? []))) out["intent"] = title(act ?? given.ops?.[0]?.mutation?.name) || "";
  for (const key of ["introduces", "resolves", "violationsAfter"] as const) if (given[key]) out[key] = problems(given[key]);
  return out as A;
}
FIELD_SIGHT.answer = (store, principal, answer, act) => answerKeptFrom(store as Store<AnySchema>, principal, answer, act);
const resolveRef = store.resolveRef;
store.resolveRef = function (this: Store<AnySchema>, arg, given, principal = { kind: "human" }) {
  return resolvedFor(this, arg, given, principal, resolveRef.call(this, arg, given, principal));
};
