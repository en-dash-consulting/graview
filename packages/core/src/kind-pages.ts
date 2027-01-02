import type { AnyGraphNode } from "./graph/types.js";
import { hostWindowStateOf } from "./host/held.js";
import { keptOnEveryRecord } from "./permissions/sight.js";
import type { Policy, Principal } from "./permissions/types.js";
import type { AnySchema } from "./schema/schema.js";
import type { Store } from "./store.js";

/*
 * `@graview/core/kind-pages` — A KIND READ A PAGE AT A TIME, AS THE SEAT SEES IT (Graview HQ
 * feature:f-page-opens-on-windows, piece 8, read today over the whole
 * Store). What `useKind`, `useCount` and a worker view's `graview.kind` and
 * `graview.count` answer from: the records of one kind the seat is served,
 * narrowed by `where`, put in `order`, and handed `page` at a time, at most
 * `WINDOW_PAGE_MOST` a page, with a count of what the seat sees.
 *
 * A page that opens on windows reads the same asks from the server, a
 * window at a time, and is held to the same page: a view written against
 * these now draws the same there. Pure, and no React: `useKind`
 * (`@graview/react/windowed`) and a worker view's host both read it. An
 * entry of its own, never the main entry's: a module a lazy part uses and
 * the first chunk reaches is placed in the first chunk.
 *
 * - A kind the app does not declare, one whose module is off and one kept
 *   from the seat are answered alike: no records, counted exactly none.
 * - `where` is held to the kind's own fields and relations: a key it does
 *   not have is refused in a sentence. A field is matched as the seat is
 *   served the record, so a field kept from the seat matches nothing.
 */

/** The most records one page holds: a window's page (`windowPage`), the same on a page that opens on windows. */
export const WINDOW_PAGE_MOST = 200;

/** One value `where` matches: a field's value, or for a relation the id of the record it links to. */
export type WhereValue = string | number | boolean;

/**
 * WHICH RECORDS, by field or relation: `{ stage: "building" }` the records
 * whose stage is building; `{ stage: ["idea", "building"] }` either;
 * `{ owner: "person:ada" }` those the relation `owner` links to that record
 * (or, for a relation another kind declares to this one, those linked from
 * it). Every key holds at once. A field that holds a list matches where it
 * holds one of the values.
 */
export type KindWhere = Readonly<Record<string, WhereValue | readonly WhereValue[]>>;

/** The order: a field's name, `-name` for the other way; several, each breaking the ties of the one before. Unsaid, the order the records were added in. */
export type KindOrder = string | readonly string[];

/** What a kind is asked for. */
export interface KindAsk {
  readonly where?: KindWhere;
  readonly order?: KindOrder;
  /** How many records a page holds: `WINDOW_PAGE_MOST` when unsaid, and never more. */
  readonly page?: number;
}

/*
 * THE READS' SOURCE, AS TYPES (Graview HQ feature:f-page-opens-on-windows,
 * piece 8): what `useKind`, `useRecord` and `useCount`
 * (`@graview/react/windowed`) read. Said here, beside the asks, so the two
 * sources share one shape without either importing the other: the
 * provider's store (`storeWindows`, in React) and a page's window cache
 * (`cacheWindows`, on `@graview/ship/browser`, which React never imports).
 */

/** A window a view asks for: a page of a kind, narrowed and put in order, or one record. */
export type WindowAsk =
  | { readonly window: "list"; readonly kind: string; readonly where?: KindWhere; readonly order?: KindOrder; readonly limit: number }
  | { readonly window: "record"; readonly id: string };

/** What a window holds now. */
export interface WindowState {
  /** Every record of the pages asked so far, as the seat is served them. */
  readonly items: readonly AnyGraphNode[];
  /** How many records the ask reaches, as the seat sees them. */
  readonly count: KindCount;
  /** Whether more are left past `items` (`more()` asks the next page). */
  readonly more: boolean;
  /** Whether what is held is waiting on an answer: never, over the store. */
  readonly loading: boolean;
  /** The seq it is as of. */
  readonly asOf: number;
  /** Why the ask cannot be answered, in a sentence: it named a field or relation the kind does not have, or one the source cannot ask yet. Nothing is held. */
  readonly refused?: string;
}

/** One window, held open while something reads it. */
export interface WindowHandle {
  /** What it holds now: the same object until it changes. */
  state(): WindowState;
  /** Told each time `state()` changes. */
  subscribe(listener: () => void): () => void;
  /** Asks for the next page; nothing where none is left. */
  more(): void;
  /** Lets it go: nothing reads it now. A source keeps a handle it closed answerable: React may subscribe it again (StrictMode replays effects). */
  close(): void;
}

/** What the reads read: the page's store, or a window cache on a page that opens on windows. */
export interface WindowSource {
  open(ask: WindowAsk): WindowHandle;
}

/** How many records the seat sees: `exact` false says "at least `count`". `asOf` is the seq it was read at. */
export interface KindCount {
  readonly count: number;
  readonly exact: boolean;
  readonly asOf: number;
}

/** An ask held to the kind: the page it is read a page of, or why it cannot be. */
export type KindAskJudged = { readonly ok: true; readonly page: number; readonly where: readonly WhereTerm[]; readonly order: readonly OrderTerm[]; readonly hidden: boolean } | { readonly ok: false; readonly says: string };

/** One key of `where`, read against the kind. */
export type WhereTerm =
  | { readonly field: string; readonly values: readonly WhereValue[] }
  | { readonly relation: string; readonly direction: "out" | "in"; readonly values: readonly string[] };

interface OrderTerm {
  readonly field: string;
  readonly down: boolean;
}

/** The fields every record keeps beside its kind's: what an order may name. */
const KEPT_BY_EVERY_RECORD = ["id", "label", "createdAt", "updatedAt"];

const isValue = (value: unknown): value is WhereValue => typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));

/** The page size asked, as a page is held to it: at least 0, at most `WINDOW_PAGE_MOST`. */
export function pageOf(asked: unknown): number {
  if (asked === undefined) return WINDOW_PAGE_MOST;
  if (typeof asked !== "number" || !Number.isFinite(asked)) return WINDOW_PAGE_MOST;
  return Math.max(0, Math.min(WINDOW_PAGE_MOST, Math.floor(asked)));
}

/** The relations a kind reads: those it declares (out), and those another kind declares to it (in). */
function relationsOf(schema: AnySchema, kind: string, kept?: ReadonlySet<string>): Map<string, "out" | "in"> {
  const ways = new Map<string, "out" | "in">();
  const definition = schema.tryDefinition(kind);
  for (const [edge, declared] of Object.entries(definition?.edges ?? {})) {
    /* A relation that leads only to kinds kept from the seat is one it is not told of, as its declaration drops it. */
    const to = (declared as { readonly to: "*" | readonly string[] }).to;
    if (to !== "*" && kept && to.length > 0 && to.every((far) => kept.has(far))) continue;
    ways.set(edge, "out");
  }
  for (const other of schema.definitions) {
    /* A kind kept from the seat declares nothing it is told of. */
    if (other.kind === kind || kept?.has(other.kind)) continue;
    for (const [edge, declared] of Object.entries(other.edges ?? {})) {
      if (ways.has(edge)) continue;
      const to = (declared as { readonly to: "*" | readonly string[] }).to;
      if (to === "*" || to.includes(kind)) ways.set(edge, "in");
    }
  }
  return ways;
}

/** The seat an ask is held for: the app's policy and who asks. Without it, the kind's declared fields. */
export interface KindAskSeat {
  readonly policy?: Policy;
  readonly principal?: Principal;
}

const listed = (names: readonly string[]): string => (names.length <= 1 ? (names[0] ?? "nothing") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * HOLDS AN ASK TO THE KIND: `where` to its fields and relations, `order` to
 * its fields, `page` to `WINDOW_PAGE_MOST`. A kind not declared, or one in
 * `kept`, is `hidden`: answered as none, its ask not judged further, so the
 * two are told apart by nothing.
 */
export function judgeKindAsk(schema: AnySchema, kind: string, ask: unknown, kept?: ReadonlySet<string>, seat?: KindAskSeat): KindAskJudged {
  const given = (ask ?? {}) as Record<string, unknown>;
  if (typeof given !== "object" || Array.isArray(given)) return { ok: false, says: "A kind is asked for with an object: { where, order, page }." };
  const page = pageOf(given.page);
  const definition = typeof kind === "string" ? schema.tryDefinition(kind) : undefined;
  if (!definition || kept?.has(kind)) return { ok: true, page, where: [], order: [], hidden: true };
  const plural = (definition as { readonly plural?: string }).plural ?? kind;
  // The fields as the seat reads its declaration (`declarationSeenBy`): one no sight that may show it the kind shows is a field the kind does not have, for that seat.
  const fields = Object.keys(((definition.fields as { readonly shape?: object }).shape ?? {}) as object).filter((field) => field !== "id" && field !== "kind" && !(seat?.principal && keptOnEveryRecord(seat.policy, seat.principal, kind, field)));
  const relations = relationsOf(schema, kind, kept);
  const where: WhereTerm[] = [];
  if (given.where !== undefined) {
    if (typeof given.where !== "object" || given.where === null || Array.isArray(given.where)) return { ok: false, says: "`where` is an object of fields and relations: { stage: \"building\" }." };
    for (const [key, wanted] of Object.entries(given.where as Record<string, unknown>)) {
      const values = Array.isArray(wanted) ? wanted : [wanted];
      if (values.length === 0 || !values.every(isValue)) return { ok: false, says: `The value for "${key}" is a string, a number or true or false, or a list of them.` };
      if (values.length > WINDOW_PAGE_MOST) return { ok: false, says: `The value for "${key}" is a list of at most ${WINDOW_PAGE_MOST}.` };
      const way = relations.get(key);
      if (way && !fields.includes(key)) {
        if (!values.every((one) => typeof one === "string")) return { ok: false, says: `"${key}" is a relation: it is matched by the id of the record it links to.` };
        where.push({ relation: key, direction: way, values: values as string[] });
        continue;
      }
      if (!fields.includes(key) && key !== "createdAt" && key !== "updatedAt") return { ok: false, says: `${plural} have no field or relation "${key}"; they have ${listed([...fields, ...relations.keys()])}.` };
      where.push({ field: key, values: values as WhereValue[] });
    }
  }
  const order: OrderTerm[] = [];
  if (given.order !== undefined) {
    const named = typeof given.order === "string" ? [given.order] : Array.isArray(given.order) ? given.order : undefined;
    if (!named || !named.every((one): one is string => typeof one === "string" && one.length > 0)) return { ok: false, says: "`order` is a field's name, or a list of them; `-name` for the other way." };
    for (const one of named) {
      const down = one.startsWith("-");
      const field = down ? one.slice(1) : one;
      if (!fields.includes(field) && !KEPT_BY_EVERY_RECORD.includes(field)) return { ok: false, says: `${plural} have no field "${field}" to put in order; they have ${listed([...fields.filter((name) => name !== "label"), ...KEPT_BY_EVERY_RECORD])}.` };
      order.push({ field, down });
    }
  }
  return { ok: true, page, where, order, hidden: false };
}

/** The graph a page is read from: the seat's view of a store. */
type Seen = Pick<Store<AnySchema>, "graph" | "servedSeq">;
type Record_ = AnyGraphNode & Readonly<Record<string, unknown>>;

/** Whether a record holds every term of `where`, as the seat is served it. */
function holds(graph: Seen["graph"], node: Record_, where: readonly WhereTerm[]): boolean {
  for (const term of where) {
    if ("field" in term) {
      if (!Object.hasOwn(node, term.field)) return false;
      const value = node[term.field];
      const values = Array.isArray(value) ? value : [value];
      if (!values.some((one) => term.values.includes(one as WhereValue))) return false;
      continue;
    }
    const linked = term.direction === "out" ? graph.outEdges(node.id, term.relation).map((edge) => edge.to) : graph.inEdges(node.id, term.relation).map((edge) => edge.from);
    if (!linked.some((id) => term.values.includes(id) && graph.has(id))) return false;
  }
  return true;
}

/* Made at the first order asked for: nothing is made where this module is only carried. */
let collator: Intl.Collator | null | undefined;
const collate = (x: string, y: string): number => {
  collator ??= typeof Intl !== "undefined" ? new Intl.Collator("en", { numeric: true, sensitivity: "base" }) : null;
  return collator ? collator.compare(x, y) : x < y ? -1 : x > y ? 1 : 0;
};

/** Two values in order: numbers by number, true after false, words as a person reads them, and a missing value last either way. */
const missing = (value: unknown): boolean => value === undefined || value === null || value === "";

function compare(a: unknown, b: unknown): number {
  const missingA = missing(a);
  const missingB = missing(b);
  if (missingA || missingB) return missingA === missingB ? 0 : missingA ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? 1 : -1;
  const x = String(a);
  const y = String(b);
  return collate(x, y);
}

/** Whether a kind's records are a host's window that was cut: the graph holds only the first of them. */
const cutByItsHost = (graph: Seen["graph"], kind: string): boolean => hostWindowStateOf(graph as never, kind)?.cut === true;

/** What a read of a kind answers: the records of the pages asked, the count, and whether more are left. */
export interface KindRead {
  readonly records: readonly AnyGraphNode[];
  readonly count: KindCount;
  readonly more: boolean;
}

/** Every record an ask reaches, in its order, and how many: what a page is cut from. */
export interface KindOrdered {
  readonly records: readonly AnyGraphNode[];
  readonly count: KindCount;
}

/**
 * EVERY RECORD OF A KIND AN ASK REACHES, as the seat is served it (`seen`,
 * the seat's view: `store.seenBy(seat)`), narrowed and in order, for an ask
 * `judgeKindAsk` held to the kind.
 */
export function orderedKind(seen: Seen, kind: string, judged: Extract<KindAskJudged, { ok: true }>): KindOrdered {
  const asOf = seen.servedSeq;
  if (judged.hidden) return { records: [], count: { count: 0, exact: true, asOf } };
  const graph = seen.graph;
  let records = (graph.nodesOfKind(kind as never) as readonly Record_[]).filter((node) => holds(graph, node, judged.where));
  if (judged.order.length > 0) {
    const at = new Map(records.map((node, index) => [node.id, index]));
    records = [...records].sort((a, b) => {
      for (const term of judged.order) {
        const x = a[term.field];
        const y = b[term.field];
        const by = compare(x, y);
        /* A missing value is last whichever way: only two held values turn. */
        if (by !== 0) return term.down && !missing(x) && !missing(y) ? -by : by;
      }
      return at.get(a.id)! - at.get(b.id)!;
    });
  }
  return { records, count: { count: records.length, exact: !cutByItsHost(graph, kind), asOf } };
}

/**
 * THE FIRST `pages` PAGES OF A KIND (`orderedKind`, cut). Read again whole
 * at each change, so a record that entered, changed or left is in its
 * place, as a window's update puts it.
 */
export function readKind(seen: Seen, kind: string, judged: Extract<KindAskJudged, { ok: true }>, pages: number): KindRead {
  const { records, count } = orderedKind(seen, kind, judged);
  const most = judged.page * Math.max(1, Math.floor(pages));
  return { records: records.slice(0, most), count, more: records.length > most };
}

/**
 * HOW MANY RECORDS OF A KIND THE SEAT SEES, narrowed by `where`: the
 * records the seat is served, read and counted, so a record its sight
 * hides is never one of them. A page that opens on windows is told the
 * window's count (`countSeen`) instead.
 */
export function countKind(seen: Seen, kind: string, judged: Extract<KindAskJudged, { ok: true }>): KindCount {
  return orderedKind(seen, kind, { ...judged, order: [] }).count;
}

/** The kinds kept from a seat on a store: those whose module is off, and those the store keeps from it. */
export function kindsKeptFromSeat(store: Pick<Store<AnySchema>, "modules"> & { readonly kindsKeptFrom?: (principal?: Principal) => ReadonlySet<string> }, principal: Principal | undefined): ReadonlySet<string> {
  const kept = new Set<string>(store.modules?.disabledKinds ?? []);
  if (typeof store.kindsKeptFrom === "function") for (const kind of store.kindsKeptFrom(principal)) kept.add(kind);
  return kept;
}
